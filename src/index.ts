import { fileURLToPath } from "url";
import path from "path";
import { CRITICAL_RULE, OC_SCRIPTING } from "./prompt";

const binDir = path.resolve(fileURLToPath(import.meta.url), "../../bin");

export default {
  id: "opencode-dacmicu",

  server: async (input: {
    startServer?: () => Promise<URL>;
    serverUrl?: URL;
  }) => {
    return {
      // System messages (role: "system") do not reach the LLM through the
      // opencode cloud provider. Inject via user-side <system-reminder>
      // instead — the same mechanism claudeMd and plan mode use.
      "experimental.chat.messages.transform": async (
        _input: {},
        output: {
          messages: Array<{ info: { role: string }; parts: Array<any> }>;
        },
      ) => {
        const firstUser = output.messages.find((m) => m.info.role === "user");
        if (!firstUser) return;
        firstUser.parts.unshift({
          type: "text",
          text: `<system-reminder>\n${CRITICAL_RULE}\n${OC_SCRIPTING}\n</system-reminder>`,
        });
      },

      // Keep system transform as fallback for providers where system messages work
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

      "shell.env": async (
        ctx: { sessionID: string; messageID: string; agent: string },
        output: { env: Record<string, string> },
      ) => {
        // Session callback context — the oc CLI binary reads these to call back
        const url = await input.startServer!();
        output.env.OPENCODE_SERVER_URL = url.toString();
        output.env.OPENCODE_SESSION_ID = ctx.sessionID;
        output.env.OPENCODE_MESSAGE_ID = ctx.messageID;
        output.env.OPENCODE_AGENT = ctx.agent;

        // Prepend plugin bin dir so `oc` is on PATH
        const existing = output.env.PATH ?? "";
        output.env.PATH = existing
          ? `${binDir}${path.delimiter}${existing}`
          : binDir;
      },

      "bash.commands": async (
        _input: Record<string, unknown>,
        output: { noTimeout: string[] },
      ) => {
        output.noTimeout.push("oc", "./oc");
      },
    };
  },
};
