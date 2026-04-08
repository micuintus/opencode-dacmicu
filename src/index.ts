import { fileURLToPath } from "url";
import path from "path";
import { CRITICAL_RULE, OC_SCRIPTING } from "./prompt";

const binDir = path.resolve(fileURLToPath(import.meta.url), "../../bin");

export default {
  id: "opencode-dacmicu",

  server: async (input: {
    startServer?: () => Promise<unknown>;
    serverUrl?: URL;
  }) => {
    // Ensure the HTTP server is listening so OPENCODE_SERVER_URL is set
    // in bash child processes before any `oc` callbacks are attempted.
    // startServer() is from our upstream PR — gracefully skip if absent.
    if (typeof input.startServer === "function") {
      await input.startServer();
    }

    return {
      // Inject scripting methodology into system prompt.
      // IMPORTANT: Append to system[0] (the main system message) rather than
      // pushing new elements. The monolithic version bakes DACMICU content
      // into the first system message via system.ts. Some providers only
      // forward the first system message, so pushing separate elements
      // causes content to land in a second message that gets dropped.
      "experimental.chat.system.transform": async (
        _input: Record<string, unknown>,
        output: { system: string[] },
      ) => {
        if (output.system.length > 0) {
          output.system[0] += "\n" + CRITICAL_RULE + "\n" + OC_SCRIPTING;
        } else {
          output.system.push(CRITICAL_RULE + "\n" + OC_SCRIPTING);
        }
      },

      // Override bash tool description to remove conflict with oc patterns.
      // Default says "DO NOT use bash for file operations" — but oc tool read/edit
      // ARE the file tools, called via bash. Soften the guidance.
      "tool.definition": async (
        def: { toolID: string },
        output: { description: string; parameters: any },
      ) => {
        if (def.toolID === "bash") {
          output.description = output.description.replace(
            "DO NOT use it for file operations (reading, writing, editing, searching, finding files) - use the specialized tools for this instead.",
            "For multi-file operations, use oc tool commands from within bash scripts. For single-file operations, use the specialized tools directly.",
          );
        }
      },

      // Put oc binary on PATH
      "shell.env": async (
        _input: Record<string, unknown>,
        output: { env: Record<string, string> },
      ) => {
        const existing = output.env.PATH ?? "";
        output.env.PATH = existing
          ? `${binDir}${path.delimiter}${existing}`
          : binDir;
      },

      // Register oc for no-timeout in bash (requires our upstream PR)
      "bash.commands": async (
        _input: Record<string, unknown>,
        output: { noTimeout: string[] },
      ) => {
        output.noTimeout.push("oc", "./oc");
      },
    };
  },
};
