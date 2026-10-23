/* eslint-disable mozilla/no-arbitrary-setTimeout */

"use strict";

// Bug 97223 - HTML tooltips (title attribute) should show when an element
// receives keyboard focus, gated on browser.html.tooltips.show_on_focus.

const PAGE_URL =
  "data:text/html," +
  encodeURIComponent(`<!doctype html><body>
    <a href="#" id="link" title="Link tooltip">Link with tooltip</a>
    <a href="#" id="plain">No tooltip here</a>
  </body>`);

function getTooltip() {
  let tooltipId = Services.appinfo.browserTabsRemoteAutostart
    ? "remoteBrowserTooltip"
    : "aHTMLTooltip";
  return document.getElementById(tooltipId);
}

function promiseTooltipShown() {
  return new Promise(resolve => {
    getTooltip().addEventListener(
      "popupshown",
      event => resolve(event.target),
      { once: true }
    );
  });
}

function promiseTooltipHidden(tooltip) {
  return new Promise(resolve => {
    tooltip.addEventListener("popuphidden", () => resolve(), { once: true });
  });
}

function getActiveElementId(browser) {
  return SpecialPowers.spawn(browser, [], () => {
    let el = content.document.activeElement;
    if (!el) {
      return "none";
    }
    return el.id || el.localName;
  });
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["ui.tooltip.delay_ms", 0],
      ["browser.html.tooltips.show_on_focus", true],
    ],
  });
});

add_task(async function test_tooltip_shown_on_keyboard_focus() {
  let tab = await BrowserTestUtils.openNewForegroundTab(gBrowser, PAGE_URL);

  info("Tab into the page: focus should land on the link and show its tooltip");
  let shown = promiseTooltipShown();
  tab.linkedBrowser.focus();
  await BrowserTestUtils.synthesizeKey("KEY_Tab", {}, tab.linkedBrowser);
  let tooltip = await shown;

  is(
    await getActiveElementId(tab.linkedBrowser),
    "link",
    "focus landed on the link via Tab"
  );
  is(
    tooltip.getAttribute("label"),
    "Link tooltip",
    "tooltip label should match the focused element's title"
  );

  info("Tabbing away should hide the tooltip");
  let hidden = promiseTooltipHidden(tooltip);
  await BrowserTestUtils.synthesizeKey("KEY_Tab", {}, tab.linkedBrowser);
  await hidden;
  is(
    await getActiveElementId(tab.linkedBrowser),
    "plain",
    "focus moved to the second link via Tab"
  );

  info("Programmatic focus must not show a tooltip");
  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    content.document.getElementById("link").focus();
  });
  await new Promise(resolve => setTimeout(resolve, 300));
  is(
    getTooltip().state,
    "closed",
    "no tooltip should show on programmatic focus"
  );

  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_tooltip_not_shown_when_pref_disabled() {
  await SpecialPowers.pushPrefEnv({
    set: [["browser.html.tooltips.show_on_focus", false]],
  });

  let tab = await BrowserTestUtils.openNewForegroundTab(gBrowser, PAGE_URL);

  let tooltipShown = false;
  getTooltip().addEventListener(
    "popupshown",
    () => {
      tooltipShown = true;
    },
    { once: true }
  );

  tab.linkedBrowser.focus();
  await BrowserTestUtils.synthesizeKey("KEY_Tab", {}, tab.linkedBrowser);
  info("Waiting to make sure no tooltip appears");
  await new Promise(resolve => setTimeout(resolve, 400));

  ok(!tooltipShown, "no tooltip should show when show_on_focus is false");
  is(getTooltip().state, "closed", "tooltip popup should stay closed");

  BrowserTestUtils.removeTab(tab);
  await SpecialPowers.popPrefEnv();
});
