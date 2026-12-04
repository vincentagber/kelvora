import { createFileRoute } from "@tanstack/react-router";
import { getRequestSessionUser } from "@/lib/auth";
import { saveUploadedFile } from "@/lib/mysql-query.server";

export const Route = createFileRoute("/api/storage/upload")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const session = await getRequestSessionUser(request);
        const url = new URL(request.url);
        const queryBucket = url.searchParams.get("bucket");
        const queryPath = url.searchParams.get("path");

        const contentType = request.headers.get("content-type") || "";
        if (contentType.includes("multipart/form-data")) {
          if (!session) {
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          }
          const formData = await request.formData();
          const bucket = String(formData.get("bucket") || queryBucket || "uploads");
          const relPath = String(formData.get("path") || queryPath || "");
          const file = formData.get("file");

          if (!relPath || !(file instanceof Blob)) {
            return Response.json({ error: "Missing file or path" }, { status: 400 });
          }
          const bytes = new Uint8Array(await file.arrayBuffer());
          const savedPath = await saveUploadedFile(bucket, relPath, bytes);
          return Response.json({ path: savedPath }, { status: 200 });
        }

        // Raw binary upload (for signed upload URLs)
        if (!queryBucket || !queryPath) {
          return Response.json({ error: "Missing bucket or path" }, { status: 400 });
        }
        const bytes = new Uint8Array(await request.arrayBuffer());
        const savedPath = await saveUploadedFile(queryBucket, queryPath, bytes);
        return Response.json({ path: savedPath }, { status: 200 });
      },
      PUT: async ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        const bucket = url.searchParams.get("bucket");
        const relPath = url.searchParams.get("path");
        if (!bucket || !relPath) {
          return Response.json({ error: "Missing bucket or path" }, { status: 400 });
        }
        const bytes = new Uint8Array(await request.arrayBuffer());
        const savedPath = await saveUploadedFile(bucket, relPath, bytes);
        return Response.json({ path: savedPath }, { status: 200 });
      },
    },
  },
});
