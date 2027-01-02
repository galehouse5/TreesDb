import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";
import { joinStreamedHtml } from "./join-streamed-html";

describe("joinStreamedHtml", () => {
  it("moves each late piece into its gap, nested ones included", () => {
    const html =
      '<main><table><tbody><tr><td>Name</td><td class="value"><template id="P:7"></template></td></tr></tbody></table></main>' +
      '<div hidden id="S:7"><b>Douglas-<template id="P:a"></template></b></div><div hidden id="S:a">Fir</div>';
    const $ = cheerio.load(joinStreamedHtml(html));
    expect($("main .value").text()).toBe("Douglas-Fir");
    expect($("[id^='S:'], template")).toHaveLength(0);
  });

  it("moves late table rows", () => {
    const html =
      '<table class="t"><tbody><tr><td>1</td></tr><template id="P:3"></template></tbody></table>' +
      '<table hidden><tbody id="S:3"><tr><td>2</td></tr></tbody></table>';
    expect(cheerio.load(joinStreamedHtml(html))(".t tr")).toHaveLength(2);
  });

  it("leaves a gap whose piece never came, and pages sent whole", () => {
    expect(joinStreamedHtml('<p><template id="P:1"></template></p>')).toContain('id="P:1"');
    expect(joinStreamedHtml("<p>Whole</p>")).toBe("<p>Whole</p>");
  });
});
