import { verifyMcpToken } from "@/lib/mcp/auth"
import { consumeMcpRequest } from "@/lib/mcp/rate-limit"
import { createConexoryMcpHandler } from "@/lib/mcp/server"

const handler = createConexoryMcpHandler(verifyMcpToken, consumeMcpRequest)

export { handler as GET, handler as POST, handler as DELETE }
