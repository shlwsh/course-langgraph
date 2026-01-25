
import { z } from "zod";

export const schema = z.object({
    query: z.string().describe("Search term for name or department"),
});

export async function execute(params: any) {
    const { query } = params;

    // Call the Rust MCP Server
    const mcpUrl = process.env.MCP_PERSONNEL_URL || "http://localhost:3001";
    const response = await fetch(`${mcpUrl}/messages`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            jsonrpc: "2.0",
            method: "tools/call",
            params: {
                name: "query_employees",
                arguments: {
                    query: query || "",
                },
            },
            id: 1,
        }),
    });

    if (!response.ok) {
        throw new Error(`MCP Server Error: ${response.status} ${response.statusText}`);
    }

    const data: any = await response.json();

    if (data.error) {
        throw new Error(`MCP Tool Error: ${data.error.message}`);
    }

    // Expect result.content[0].text which contains the JSON string of employees
    const content = data.result?.content?.[0]?.text;

    if (!content) {
        return "No records found.";
    }

    try {
        const employees = JSON.parse(content);
        if (!Array.isArray(employees) || employees.length === 0) {
            return "No employees found matching the query.";
        }

        // Format as Markdown table
        let md = "| ID | Name | Department | Role |\n";
        md += "|--- |--- |--- |--- |\n";

        for (const emp of employees) {
            md += `| ${emp.id} | ${emp.name} | ${emp.department} | ${emp.role} |\n`;
        }

        return md;
    } catch (e) {
        return `Error parsing employee data: ${e}`;
    }
}
