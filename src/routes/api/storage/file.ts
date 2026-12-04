import { createFileRoute } from "@tanstack/react-router";
import fs from "node:fs/promises";
import path from "node:path";
import { resolveSafeUploadPath } from "@/lib/mysql-query.server";

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".csv": "text/csv",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export const Route = createFileRoute("/api/storage/file")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        const bucket = url.searchParams.get("bucket") || "";
        const relPath = url.searchParams.get("path") || "";

        if (!bucket || !relPath) {
          return Response.json({ error: "Missing bucket or path" }, { status: 400 });
        }

        try {
          const filePath = resolveSafeUploadPath(bucket, relPath);
          const bytes = await fs.readFile(filePath);
          const ext = path.extname(filePath).toLowerCase();
          const contentType = MIME_MAP[ext] || "application/octet-stream";

          return new Response(bytes, {
            status: 200,
            headers: {
              "Content-Type": contentType,
              "Cache-Control": "private, max-age=3600",
            },
          });
        } catch {
          return Response.json({ error: "File not found" }, { status: 404 });
        }
      },
    },
  },
});
