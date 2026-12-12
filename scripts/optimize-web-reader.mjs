import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const webDir = resolve("dist/book/web");
const chaptersDir = join(webDir, "chapters");
const articleOpen = '<article class="reader-flow">';

function compactReader(html, selectedChapter) {
  const articleStart = html.indexOf(articleOpen);
  const articleEnd = html.indexOf("</article>", articleStart);
  if (articleStart < 0 || articleEnd < 0) {
    throw new Error("Generated web page is missing the reader flow");
  }

  const flowStart = articleStart + articleOpen.length;
  const flow = html.slice(flowStart, articleEnd);
  const firstChapter = flow.indexOf('<section class="book-chapter"');
  const backMatter = flow.indexOf('<section class="back-matter');
  if (firstChapter < 0 || backMatter < 0) {
    throw new Error("Generated reader flow is missing chapter or back matter sections");
  }

  const prefix = flow.slice(0, firstChapter);
  const suffix = flow.slice(backMatter);
  let selected = "";
  if (selectedChapter) {
    const chapterStart = flow.indexOf(
      `<section class="book-chapter" data-chapter="${selectedChapter}"`,
    );
    if (chapterStart < 0) {
      throw new Error(`Generated reader is missing ${selectedChapter}`);
    }
    const nextChapter = flow.indexOf('<section class="book-chapter"', chapterStart + 1);
    selected = flow.slice(chapterStart, nextChapter >= 0 ? nextChapter : backMatter);
  }

  return html.slice(0, flowStart) + prefix + selected + suffix + html.slice(articleEnd);
}

const indexPath = join(webDir, "index.html");
writeFileSync(indexPath, compactReader(readFileSync(indexPath, "utf8"), null));

for (const name of readdirSync(chaptersDir).filter((file) => /^ch\d+\.html$/.test(file))) {
  const slug = name.slice(0, -".html".length);
  const path = join(chaptersDir, name);
  writeFileSync(path, compactReader(readFileSync(path, "utf8"), slug));
}

console.log("Optimized web reader: each page now paginates only its active chapter.");
