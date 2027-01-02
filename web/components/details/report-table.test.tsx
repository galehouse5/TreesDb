import * as cheerio from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReportRow, ReportTable } from "./report-table";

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
});
