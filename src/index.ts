import { fileURLToPath } from "url"
import path from "path"
import { CRITICAL_RULE, OC_SCRIPTING } from "./prompt"

const binDir = path.resolve(fileURLToPath(import.meta.url), "../../bin")

export const server = async () => ({
  // Inject scripting methodology into system prompt
  "experimental.chat.system.transform": async (_input: any, output: { system: string[] }) => {
    output.system.push(CRITICAL_RULE)
    output.system.push(OC_SCRIPTING)
  },

  // Override bash tool description to remove conflict with oc patterns.
  // Default says "DO NOT use bash for file operations" — but oc tool read/edit
  // ARE the file tools, called via bash. Soften the guidance.
  "tool.definition": async (input: { toolID: string }, output: { description: string; parameters: any }) => {
    if (input.toolID === "bash") {
      output.description = output.description.replace(
        "DO NOT use it for file operations (reading, writing, editing, searching, finding files) - use the specialized tools for this instead.",
        "For multi-file operations, use oc tool commands from within bash scripts. For single-file operations, use the specialized tools directly.",
      )
    }
  },

  // Put oc binary on PATH
  "shell.env": async (_input: any, output: { env: Record<string, string> }) => {
    const existing = output.env.PATH ?? ""
    output.env.PATH = existing ? `${binDir}${path.delimiter}${existing}` : binDir
  },

  // Register oc for no-timeout in bash
  "bash.commands": async (_input: any, output: { noTimeout: string[] }) => {
    output.noTimeout.push("oc", "./oc")
  },
})
