import * as cheerio from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReportRow, ReportTable, ScoreGrid } from "./report-table";

function row(props: { tone?: "data" | "text" }, value: string) {
  const $ = cheerio.load(renderToStaticMarkup(<ReportTable><ReportRow label="Field" {...props}>{value}</ReportRow></ReportTable>));
  return { hidden: $("tr").attr("hidden") !== undefined, text: $("td.value").text(), dash: $("[aria-hidden]").length === 1 };
}

describe("empty values (D-045)", () => {
  it("shows a dash for a missing number and keeps the words in the HTML", () => {
    expect(row({}, "(not enough data)")).toEqual({ hidden: false, text: "(not enough data)", dash: true });
  });

  it("hides a missing text row and keeps the words in the HTML", () => {
    expect(row({ tone: "text" }, "(none)")).toEqual({ hidden: true, text: "(none)", dash: false });
  });

  it("still shows (private) and real values", () => {
    expect(row({ tone: "text" }, "(private)")).toEqual({ hidden: false, text: "(private)", dash: false });
    expect(row({ tone: "text" }, "Near the road")).toEqual({ hidden: false, text: "Near the road", dash: false });
    expect(row({}, "12.5")).toEqual({ hidden: false, text: "12.5", dash: false });
  });

  it("puts a dash in the score grid only where a score is missing", () => {
    const $ = cheerio.load(renderToStaticMarkup(<ScoreGrid rhi={["115.16", "109.63", "(not enough data)"]} rgi={["10.30", "8.50", "(not enough data)"]} />));
    expect($("td").map((_, td) => $(td).find("[aria-hidden]").length).get()).toEqual([0, 0, 1, 0, 0, 1]);
    expect($("table").hasClass("reports_table")).toBe(false);
  });
});
