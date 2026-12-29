import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { SAMPLES } from "../tests/samples";

const OFF = "http://localhost:3100", ON = "http://localhost:3101";
const bakery = SAMPLES[0].request;
const tab = async (page: Page, name: string) => { const b = page.getByRole("button", { name, exact: true }); if (await b.isVisible()) await b.click(); };
const paste = async (page: Page, text: string, url = OFF) => { await page.goto(url); await page.getByLabel("Client’s message").fill(text); await page.getByRole("button", { name: "Read this request" }).click(); };
const clip = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);

test("paste, guess, review, edit and copy", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await paste(page, bakery);
  await page.getByLabel("How many pages or screens?").fill("5");
  await page.getByLabel("When must it be ready?").fill("2027-01-17");
  await page.getByRole("group", { name: "Who writes the text?" }).getByLabel("The client").check({ force: true });
  await page.getByRole("button", { name: "Show me the review" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The client did not back up 2 of your 3 guesses");
  await expect(page.getByRole("row", { name: /Pages or screens/ })).toContainText("The client said this");
  await expect(page.getByRole("row", { name: /Deadline/ })).toContainText("This is your guess");
  await expect(page.getByText("4 confirmed")).toBeVisible();

  await tab(page, "Brief and questions");
  await page.getByLabel("Budget", { exact: true }).fill("₹30,000, agreed by phone");
  await expect(page.getByText("Edited by you.")).toBeVisible();
  await page.getByRole("button", { name: "Copy brief" }).click();
  await expect(page.getByText("Brief copied")).toBeVisible();
  const brief = await clip(page);
  expect(brief).toContain("Budget (edited by me)\n- ₹30,000, agreed by phone");
  expect(brief).toContain("Deadline\n- To be confirmed");
  expect(brief).toContain("[ ] Gallery page");
  expect(brief).not.toMatch(/14 Feb/);

  await page.getByRole("button", { name: "Copy questions" }).click();
  await expect(page.getByText("Questions copied")).toBeVisible();
  expect(await clip(page)).toContain("What exact date must this be ready?");
  expect(errors).toEqual([]);
});

test("a refresh keeps the draft and Clear everything removes it", async ({ page }) => {
  await paste(page, bakery);
  await page.getByRole("button", { name: "Skip this step" }).click();
  await tab(page, "Brief and questions");
  await page.getByLabel("Purpose", { exact: true }).fill("Changed by hand");
  await page.reload();
  await tab(page, "Brief and questions");
  await expect(page.getByLabel("Purpose", { exact: true })).toHaveValue("Changed by hand");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByLabel("Client’s message")).toHaveValue("");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("clicking a phrase shows its label, and points can be removed and brought back", async ({ page }) => {
  await paste(page, bakery);
  await page.getByRole("button", { name: "Skip this step" }).click();
  await tab(page, "Message");
  await page.getByRole("button", { name: /^maybe online payment later/ }).click();
  await expect(page.locator(".pt.on")).toContainText("not settled yet");
  await page.getByRole("button", { name: /^Remove “5 pages/ }).click();
  await expect(page.getByText("3 confirmed")).toBeVisible();
  await page.getByRole("button", { name: /Bring back 1/ }).click();
  await expect(page.getByText("4 confirmed")).toBeVisible();
});

test("bad input gets a clear message", async ({ page }) => {
  await page.goto(OFF);
  const go = page.getByRole("button", { name: "Read this request" });
  await go.click();
  await expect(page.getByText("Paste the client’s message first.")).toBeVisible();
  await page.getByLabel("Client’s message").fill("hello");
  await go.click();
  await expect(page.getByText(/too short/)).toBeVisible();
  await page.getByLabel("Client’s message").fill("Hey, how are you? Shall we meet for coffee tomorrow evening?");
  await go.click();
  await expect(page.getByText(/no project details/)).toBeVisible();
});

test("still works when the AI service cannot be reached", async ({ page }) => {
  await paste(page, bakery, ON);
  await page.getByRole("button", { name: "Skip this step" }).click();
  await expect(page.getByText(/The AI did not answer/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("4 confirmed")).toBeVisible();
});

test("the gate blocks an AI that makes things up", async ({ page }) => {
  await page.route("**/api/analyze", (r) => r.fulfill({ json: { points: [
    { topic: "features", text: "Live chat", quote: "add live chat" },
    { topic: "features", text: "Online payment", quote: "online payment" },
    { topic: "deadline", text: "Ready by 14 February", quote: "before Valentine’s week" },
    { topic: "purpose", text: "Bakery website", quote: "website for our bakery" },
  ] } }));
  await paste(page, bakery, ON);
  await page.getByRole("button", { name: "Skip this step" }).click();
  await expect(page.getByText(/Read by Gemini AI/)).toBeVisible();
  await page.getByText("1 AI suggestion was blocked").click();
  await expect(page.getByText("This phrase is not in the request")).toBeVisible();
  await tab(page, "Brief and questions");
  await expect(page.getByLabel("Deadline", { exact: true })).toHaveValue("To be confirmed");
});

test("private mode never calls the server", async ({ page }) => {
  let called = false;
  await page.route("**/api/analyze", (r) => { called = true; return r.abort(); });
  await page.goto(ON);
  await page.getByLabel(/Keep it on this device/).check();
  await page.getByLabel("Client’s message").fill(bakery);
  await page.getByRole("button", { name: "Read this request" }).click();
  await page.getByRole("button", { name: "Skip this step" }).click();
  await expect(page.getByText(/without AI/)).toBeVisible();
  expect(called).toBe(false);
});

test("no accessibility errors, no sideways scrolling, works by keyboard", async ({ page }) => {
  await page.goto(OFF);
  await axe(page);
  await page.getByLabel("Client’s message").fill(bakery);
  await page.getByRole("button", { name: "Read this request" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await axe(page);
  await page.getByLabel("How many pages or screens?").fill("8");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The client did not back up your guess");
  for (const t of ["Message", "Review", "Brief and questions"]) { await tab(page, t); await axe(page); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const cut = await page.locator(".grow textarea").evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => (e as HTMLTextAreaElement).value));
  expect(cut, "text boxes that hide part of their text").toEqual([]);
});
