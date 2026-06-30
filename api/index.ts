import express from "express";
import path from "path";
import { Document, Packer, Paragraph, TextRun, AlignmentType, PageBreak } from "docx";
import JSZip from "jszip";

const app = express();

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

app.post("/api/download/docx", async (req, res) => {
  try {
    const { submissions } = req.body;
    if (!submissions || !Array.isArray(submissions) || submissions.length === 0) {
      return res.status(400).json({ error: "다운로드할 작품이 없습니다." });
    }
    const sections: any[] = [];
    for (let i = 0; i < submissions.length; i++) {
      const sub = submissions[i];
      const genreLabel =
        sub.genre === "novel" ? "소설" :
        sub.genre === "play" ? "희곡" :
        sub.genre === "criticism" ? "문학비평" :
        sub.genre === "scenario" ? "시나리오·영상 비평" : "시 및 시 비평";
      const children: any[] = [];
      children.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `[졸업작품집 수록용 원고 - ${genreLabel}]`, font: "Batang", size: 18, color: "666666" })] }));
      children.push(new Paragraph({ text: "" }));
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400, after: 400 }, children: [new TextRun({ text: sub.title || `${sub.studentName}의 수록 시 선집`, font: "Batang", bold: true, size: 36 })] }));
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 800 }, children: [new TextRun({ text: `학번: ${sub.studentId}  |  이름: ${sub.studentName}  |  장르: ${genreLabel}`, font: "Batang", size: 22, color: "333333" })] }));
      if (sub.genre !== "poetry") {
        (sub.content || "").split("\n").forEach((pText: string) => {
          children.push(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { line: 360, before: 120, after: 120 }, indent: { firstLine: 440 }, children: [new TextRun({ text: pText, font: "Batang", size: 22 })] }));
        });
      } else {
        let poemsList = sub.poems || [];
        if (typeof sub.poemsJson === "string") try { poemsList = JSON.parse(sub.poemsJson); } catch (e) {}
        const selectedPoems = poemsList.filter((p: any) => p.publicationStatus === "수록" || !p.publicationStatus);
        if (selectedPoems.length === 0) {
          children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "(수록 선정된 시가 없습니다.)", font: "Batang", italics: true, size: 22 })] }));
        } else {
          selectedPoems.forEach((poem: any, index: number) => {
            children.push(new Paragraph({ text: "", spacing: { before: 200 } }));
            children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300, after: 300 }, children: [new TextRun({ text: `[시 ${index + 1}] ${poem.title}`, font: "Batang", bold: true, size: 26 })] }));
            (poem.content || "").split("\n").forEach((line: string) => {
              children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 280, before: 60, after: 60 }, children: [new TextRun({ text: line, font: "Batang", size: 22 })] }));
            });
          });
        }
      }
      sections.push({ properties: { page: { margin: { top: 1700, bottom: 1700, left: 1700, right: 1700 } } }, children });
      if (i < submissions.length - 1) children.push(new Paragraph({ children: [new PageBreak()] }));
    }
    const doc = new Document({ sections });
    const buffer = await Packer.toBuffer(doc);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", "attachment; filename=graduation_works_combined.docx");
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ error: "문서 생성 오류: " + err.message });
  }
});

app.post("/api/download/zip", async (req, res) => {
  try {
    const { submissions } = req.body;
    if (!submissions || !Array.isArray(submissions) || submissions.length === 0) {
      return res.status(400).json({ error: "다운로드할 작품이 없습니다." });
    }
    const zip = new JSZip();
    for (let i = 0; i < submissions.length; i++) {
      const sub = submissions[i];
      const genreLabel =
        sub.genre === "novel" ? "소설" :
        sub.genre === "play" ? "희곡" :
        sub.genre === "criticism" ? "문학비평" :
        sub.genre === "scenario" ? "시나리오·영상 비평" : "시 및 시 비평";
      const children: any[] = [];
      children.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `[졸업작품집 수록용 원고 - ${genreLabel}]`, font: "Batang", size: 18, color: "666666" })] }));
      children.push(new Paragraph({ text: "" }));
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400, after: 400 }, children: [new TextRun({ text: sub.title || `${sub.studentName}의 수록 시 선집`, font: "Batang", bold: true, size: 36 })] }));
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 800 }, children: [new TextRun({ text: `학번: ${sub.studentId}  |  이름: ${sub.studentName}  |  장르: ${genreLabel}`, font: "Batang", size: 22, color: "333333" })] }));
      if (sub.genre !== "poetry") {
        (sub.content || "").split("\n").forEach((pText: string) => {
          children.push(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { line: 360, before: 120, after: 120 }, indent: { firstLine: 440 }, children: [new TextRun({ text: pText, font: "Batang", size: 22 })] }));
        });
      } else {
        let poemsList = sub.poems || [];
        if (typeof sub.poemsJson === "string") try { poemsList = JSON.parse(sub.poemsJson); } catch (e) {}
        const selectedPoems = poemsList.filter((p: any) => p.publicationStatus === "수록" || !p.publicationStatus);
        if (selectedPoems.length === 0) {
          children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "(수록 선정된 시가 없습니다.)", font: "Batang", italics: true, size: 22 })] }));
        } else {
          selectedPoems.forEach((poem: any, index: number) => {
            children.push(new Paragraph({ text: "", spacing: { before: 200 } }));
            children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300, after: 300 }, children: [new TextRun({ text: `[시 ${index + 1}] ${poem.title}`, font: "Batang", bold: true, size: 26 })] }));
            (poem.content || "").split("\n").forEach((line: string) => {
              children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 280, before: 60, after: 60 }, children: [new TextRun({ text: line, font: "Batang", size: 22 })] }));
            });
          });
        }
      }
      const studentDoc = new Document({ sections: [{ properties: { page: { margin: { top: 1700, bottom: 1700, left: 1700, right: 1700 } } }, children }] });
      const studentDocBuffer = await Packer.toBuffer(studentDoc);
      zip.file(`${sub.studentId}_${sub.studentName}_[${genreLabel}].docx`, studentDocBuffer);
    }
    const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", "attachment; filename=graduation_works_individual_files.zip");
    res.send(zipBuffer);
  } catch (err: any) {
    res.status(500).json({ error: "ZIP 생성 오류: " + err.message });
  }
});

const distPath = path.join(process.cwd(), "dist");
app.use(express.static(distPath));
app.get("*", (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

export default app;