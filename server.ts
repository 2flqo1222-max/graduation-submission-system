import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import { createServer as createViteServer } from "vite";
import { Document, Packer, Paragraph, TextRun, AlignmentType, PageBreak, HeadingLevel } from "docx";
import JSZip from "jszip";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // API Route: Download Single Combined DOCX
  app.post("/api/download/docx", async (req, res) => {
    try {
      const { submissions } = req.body;
      if (!submissions || !Array.isArray(submissions) || submissions.length === 0) {
        return res.status(400).json({ error: "다운로드할 작품이 없습니다." });
      }

      // We will build a single DOCX document with multiple sections (one per student)
      const sections: any[] = [];

      for (let i = 0; i < submissions.length; i++) {
        const sub = submissions[i];
        const genreLabel = sub.genre === "novel" ? "소설" :
                           sub.genre === "play" ? "희곡" :
                           sub.genre === "criticism" ? "문학비평" :
                           sub.genre === "scenario" ? "시나리오·영상 비평" : "시 및 시 비평";

        const children: any[] = [];

        // Header Metadata
        children.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `[졸업작품집 수록용 원고 - ${genreLabel}]`,
                font: "Batang",
                size: 18, // 9pt
                color: "666666",
              }),
            ],
          })
        );

        // Divider
        children.push(new Paragraph({ text: "" }));

        // Title
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 400, after: 400 },
            children: [
              new TextRun({
                text: sub.title || `${sub.studentName}의 수록 시 선집`,
                font: "Batang",
                bold: true,
                size: 36, // 18pt
              }),
            ],
          })
        );

        // Student Metadata
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 800 },
            children: [
              new TextRun({
                text: `학번: ${sub.studentId}  |  이름: ${sub.studentName}  |  장르: ${genreLabel}`,
                font: "Batang",
                size: 22, // 11pt
                color: "333333",
              }),
            ],
          })
        );

        // Main Body Content
        if (sub.genre !== "poetry") {
          // Genre A
          const paragraphsText = (sub.content || "").split("\n");
          paragraphsText.forEach((pText: string) => {
            children.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { line: 360, before: 120, after: 120 }, // 1.5 line spacing, fine gaps
                indent: { firstLine: 440 }, // Indent first line (approx 2 characters)
                children: [
                  new TextRun({
                    text: pText,
                    font: "Batang",
                    size: 22, // 11pt
                  }),
                ],
              })
            );
          });
        } else {
          // Genre B: Poetry
          // Parse poems (either as parsed array or JSON string)
          let poemsList = sub.poems || [];
          if (typeof sub.poemsJson === "string") {
            try {
              poemsList = JSON.parse(sub.poemsJson);
            } catch (e) {}
          }

          // Filter only poems marked as "수록" (or default to all if none explicitly evaluated yet)
          const selectedPoems = poemsList.filter((p: any) => p.publicationStatus === "수록" || !p.publicationStatus);

          if (selectedPoems.length === 0) {
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "(수록 선정된 시가 없습니다.)",
                    font: "Batang",
                    italics: true,
                    size: 22,
                  }),
                ],
              })
            );
          } else {
            selectedPoems.forEach((poem: any, index: number) => {
              // Poem spacing
              children.push(new Paragraph({ text: "", spacing: { before: 200 } }));

              // Poem Title
              children.push(
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 300, after: 300 },
                  children: [
                    new TextRun({
                      text: `[시 ${index + 1}] ${poem.title}`,
                      font: "Batang",
                      bold: true,
                      size: 26, // 13pt
                    }),
                  ],
                })
              );

              // Poem Lines
              const poemLines = (poem.content || "").split("\n");
              poemLines.forEach((line: string) => {
                children.push(
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { line: 280, before: 60, after: 60 },
                    children: [
                      new TextRun({
                        text: line,
                        font: "Batang",
                        size: 22, // 11pt
                      }),
                    ],
                  })
                );
              });

              // Page break for each poem in poetry selection to keep it beautiful, or small space?
              // Standard layout: 10 poems can be continuous but separated by spacing.
            });
          }
        }

        // Add Section
        sections.push({
          properties: {
            page: {
              margin: {
                top: 1700, // 30mm approx
                bottom: 1700,
                left: 1700,
                right: 1700,
              },
            },
          },
          children: children,
        });

        // Add page break if not the last student
        if (i < submissions.length - 1) {
          children.push(new Paragraph({ children: [new PageBreak()] }));
        }
      }

      const doc = new Document({ sections });
      const buffer = await Packer.toBuffer(doc);

      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", "attachment; filename=graduation_works_combined.docx");
      res.send(buffer);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "문서 생성 오류: " + err.message });
    }
  });

  // API Route: Download Individual ZIP
  app.post("/api/download/zip", async (req, res) => {
    try {
      const { submissions } = req.body;
      if (!submissions || !Array.isArray(submissions) || submissions.length === 0) {
        return res.status(400).json({ error: "다운로드할 작품이 없습니다." });
      }

      const zip = new JSZip();

      for (let i = 0; i < submissions.length; i++) {
        const sub = submissions[i];
        const genreLabel = sub.genre === "novel" ? "소설" :
                           sub.genre === "play" ? "희곡" :
                           sub.genre === "criticism" ? "문학비평" :
                           sub.genre === "scenario" ? "시나리오·영상 비평" : "시 및 시 비평";

        const children: any[] = [];

        // Header Metadata
        children.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `[졸업작품집 수록용 원고 - ${genreLabel}]`,
                font: "Batang",
                size: 18,
                color: "666666",
              }),
            ],
          })
        );

        children.push(new Paragraph({ text: "" }));

        // Title
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 400, after: 400 },
            children: [
              new TextRun({
                text: sub.title || `${sub.studentName}의 수록 시 선집`,
                font: "Batang",
                bold: true,
                size: 36,
              }),
            ],
          })
        );

        // Student Metadata
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 800 },
            children: [
              new TextRun({
                text: `학번: ${sub.studentId}  |  이름: ${sub.studentName}  |  장르: ${genreLabel}`,
                font: "Batang",
                size: 22,
                color: "333333",
              }),
            ],
          })
        );

        // Body Content
        if (sub.genre !== "poetry") {
          const paragraphsText = (sub.content || "").split("\n");
          paragraphsText.forEach((pText: string) => {
            children.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { line: 360, before: 120, after: 120 },
                indent: { firstLine: 440 },
                children: [
                  new TextRun({
                    text: pText,
                    font: "Batang",
                    size: 22,
                  }),
                ],
              })
            );
          });
        } else {
          // Poetry
          let poemsList = sub.poems || [];
          if (typeof sub.poemsJson === "string") {
            try {
              poemsList = JSON.parse(sub.poemsJson);
            } catch (e) {}
          }

          const selectedPoems = poemsList.filter((p: any) => p.publicationStatus === "수록" || !p.publicationStatus);

          if (selectedPoems.length === 0) {
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "(수록 선정된 시가 없습니다.)",
                    font: "Batang",
                    italics: true,
                    size: 22,
                  }),
                ],
              })
            );
          } else {
            selectedPoems.forEach((poem: any, index: number) => {
              children.push(new Paragraph({ text: "", spacing: { before: 200 } }));

              children.push(
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 300, after: 300 },
                  children: [
                    new TextRun({
                      text: `[시 ${index + 1}] ${poem.title}`,
                      font: "Batang",
                      bold: true,
                      size: 26,
                    }),
                  ],
                })
              );

              const poemLines = (poem.content || "").split("\n");
              poemLines.forEach((line: string) => {
                children.push(
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { line: 280, before: 60, after: 60 },
                    children: [
                      new TextRun({
                        text: line,
                        font: "Batang",
                        size: 22,
                      }),
                    ],
                  })
                );
              });
            });
          }
        }

        const studentDoc = new Document({
          sections: [
            {
              properties: {
                page: {
                  margin: {
                    top: 1700,
                    bottom: 1700,
                    left: 1700,
                    right: 1700,
                  },
                },
              },
              children: children,
            },
          ],
        });

        const studentDocBuffer = await Packer.toBuffer(studentDoc);
        const fileName = `${sub.studentId}_${sub.studentName}_[${genreLabel}].docx`;
        zip.file(fileName, studentDocBuffer);
      }

      const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", "attachment; filename=graduation_works_individual_files.zip");
      res.send(zipBuffer);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "ZIP 생성 오류: " + err.message });
    }
  });

  // Serve static assets or mount Vite dev server
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
