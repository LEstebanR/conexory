import { verifyMcpToken } from "@/lib/mcp/auth"
import { createConexoryMcpHandler } from "@/lib/mcp/server"

const handler = createConexoryMcpHandler(verifyMcpToken)

export { handler as GET, handler as POST, handler as DELETE }
