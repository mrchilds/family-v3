import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";

// Run `npm run dev` first, or point KIN_TEST_URL at a running preview.
// SpeechRecognition is simulated; this does not validate microphone hardware
// or availability of Safari/Chrome's external speech recognition service.
const baseURL = process.env.KIN_TEST_URL || "http://127.0.0.1:3000";
const executablePath =
  process.env.KIN_CHROMIUM_PATH ||
  (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox"],
});
const errors = [];
let assertions = 0;
let activePage;
const nav = [
  ["Today", /Good afternoon, family/],
  ["Family calendar", /All our plans, together/],
  ["Routines & jobs", /Little jobs\. Big life skills/],
  ["Shopping list", /Never forget the milk/],
  ["Meal planner", /Good food, less thinking/],
  ["Family space", /Our favourite little team/],
];

async function check(name, run) {
  await run();
  assertions += 1;
  console.log(`✓ ${name}`);
}

async function navigate(page, label) {
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("button", { name: label, exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText(
    nav.find(([name]) => name === label)[1],
  );
}

async function storage(page, key) {
  return page.evaluate(
    (name) => JSON.parse(localStorage.getItem(`kin-v1-${name}`) || "null"),
    key,
  );
}

async function openVoice(page) {
  await page.locator(".floating-voice").click();
  await expect(
    page.getByRole("dialog", { name: "Talk to kin", exact: true }),
  ).toBeVisible();
}

async function closeVoice(page) {
  await page.getByRole("button", { name: "Close voice assistant" }).click();
  await expect(
    page.getByRole("dialog", { name: "Talk to kin", exact: true }),
  ).toBeHidden();
}

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
  });
  await context.addInitScript(() => {
    if (localStorage.getItem("kin-v1-speech") === null)
      localStorage.setItem("kin-v1-speech", "false");
  });
  const page = await context.newPage();
  activePage = page;
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(baseURL);
  await page.evaluate(() => document.fonts.ready);

  for (const [label] of nav) {
    await check(`${label} navigation renders its page`, () =>
      navigate(page, label),
    );
  }

  await navigate(page, "Today");
  await check("Leo can complete his football-kit routine", async () => {
    await page
      .getByRole("button", {
        name: "Complete Football kit packed for Leo",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Undo Football kit packed for Leo",
        exact: true,
      }),
    ).toHaveAttribute("aria-pressed", "true");
  });
  await check("Completed routine survives a page reload", async () => {
    await page.reload();
    await expect(
      page.getByRole("button", {
        name: "Undo Football kit packed for Leo",
        exact: true,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    assert.equal(
      (await storage(page, "tasks")).find((task) => task.id === "t3").done,
      true,
    );
  });

  await check("Typed assistant request adds real grocery items", async () => {
    await openVoice(page);
    await page
      .getByRole("textbox", { name: "Message kin" })
      .fill("Add strawberries and oat milk to shopping");
    await page
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await expect(page.locator(".voice-reply")).toContainText(
      /Added strawberries and oat milk/,
    );
    await closeVoice(page);
    await navigate(page, "Shopping list");
    await expect(
      page.getByRole("button", { name: "Check off Strawberries", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Check off Oat milk", exact: true }),
    ).toBeVisible();
  });
  await check("Grocery check-off survives a reload", async () => {
    await page
      .getByRole("button", { name: "Check off Strawberries", exact: true })
      .click();
    await page.reload();
    await navigate(page, "Shopping list");
    await expect(
      page.getByRole("button", { name: "Uncheck Strawberries", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    assert.equal(
      (await storage(page, "shopping")).find((item) => item.name === "Oat milk")
        .checked,
      false,
    );
  });

  await navigate(page, "Family calendar");
  await check(
    "Week navigation keeps selected date and event list in the visible week",
    async () => {
      await expect(page.locator(".selected-date-label")).toHaveText(
        "Friday 4 December",
      );
      await page
        .getByRole("button", { name: "Next week", exact: true })
        .click();
      await expect(page.locator(".selected-date-label")).toHaveText(
        "Friday 11 December",
      );
      await expect(page.locator(".week-day.selected")).toHaveText(/Fri11/);
      await expect(
        page.locator(".calendar-full .event-description"),
      ).toHaveCount(0);
      await page
        .getByRole("button", { name: "Previous week", exact: true })
        .click();
      await expect(page.locator(".selected-date-label")).toHaveText(
        "Friday 4 December",
      );
      await expect(
        page.locator(".calendar-full .event-description"),
      ).toHaveCount(4);
      await page
        .getByRole("button", { name: "Previous week", exact: true })
        .click();
      await expect(page.locator(".selected-date-label")).toHaveText(
        "Friday 27 November",
      );
      await page
        .getByRole("button", { name: "Next week", exact: true })
        .click();
      await expect(page.locator(".selected-date-label")).toHaveText(
        "Friday 4 December",
      );
    },
  );
  await check(
    "Add-plan form uses the selected day and persists the new event",
    async () => {
      await page
        .getByRole("button", { name: "Next week", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Add a plan", exact: true })
        .click();
      const dialog = page.getByRole("dialog", { name: "A new little plan" });
      await expect(dialog.getByLabel("Which day?")).toHaveValue("2026-12-11");
      await dialog
        .getByLabel("What’s the plan?")
        .fill("Family swim smoke check");
      await dialog.getByLabel("Who’s it for?").selectOption("ella");
      await dialog.getByLabel("What time?").fill("17:30");
      await dialog.getByPlaceholder("e.g. Riverside park").fill("Local pool");
      await dialog
        .getByRole("button", { name: "Add to our calendar", exact: true })
        .click();
      await expect(
        page
          .locator(".event-description")
          .filter({ hasText: "Family swim smoke check" }),
      ).toBeVisible();
      await page.reload();
      await navigate(page, "Family calendar");
      await page
        .getByRole("button", { name: "Next week", exact: true })
        .click();
      await expect(
        page
          .locator(".event-description")
          .filter({ hasText: "Family swim smoke check" }),
      ).toBeVisible();
      const added = (await storage(page, "events")).find(
        (event) => event.title === "Family swim smoke check",
      );
      assert.equal(added.date, "2026-12-11");
      assert.equal(added.time, "17:30");
      assert.deepEqual(added.personIds, ["ella"]);
    },
  );

  await check("Family note can be pinned and survives a reload", async () => {
    await navigate(page, "Family space");
    await page
      .getByRole("textbox", { name: "Family note", exact: true })
      .fill("Smoke check: pancakes together on Sunday");
    await page.getByRole("button", { name: "Pin it", exact: true }).click();
    await expect(
      page
        .locator(".sticky-note")
        .filter({ hasText: "Smoke check: pancakes together on Sunday" }),
    ).toBeVisible();
    await page.reload();
    await navigate(page, "Family space");
    await expect(
      page
        .locator(".sticky-note")
        .filter({ hasText: "Smoke check: pancakes together on Sunday" }),
    ).toBeVisible();
  });

  await check(
    "Meal ingredients are added once with existing groceries deduplicated",
    async () => {
      await navigate(page, "Meal planner");
      const before = await storage(page, "shopping");
      await page
        .getByRole("button", {
          name: "Add ingredients to our list",
          exact: true,
        })
        .click();
      await expect
        .poll(async () => (await storage(page, "shopping")).length)
        .toBeGreaterThan(before.length);
      const first = await storage(page, "shopping");
      for (const name of [
        "Salmon fillets",
        "Rice",
        "Cucumber",
        "Avocados",
        "Soy sauce",
      ]) {
        assert.equal(
          first.filter((item) => item.name === name && !item.checked).length,
          1,
          `${name} is present once`,
        );
      }
      await page
        .getByRole("button", {
          name: "Add ingredients to our list",
          exact: true,
        })
        .click();
      await expect(page.getByRole("status")).toContainText(
        "All ingredients are already on your list.",
      );
      assert.equal((await storage(page, "shopping")).length, first.length);
    },
  );

  for (const viewport of [
    { width: 1440, height: 1050 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    for (const [label] of nav) {
      await check(
        `${label} has no horizontal overflow at ${viewport.width}×${viewport.height}`,
        async () => {
          await navigate(page, label);
          const dimensions = await page.evaluate(() => ({
            viewport: innerWidth,
            content: document.documentElement.scrollWidth,
          }));
          assert.ok(
            dimensions.content <= dimensions.viewport,
            JSON.stringify(dimensions),
          );
        },
      );
    }
    await check(
      `Settings remains reachable at ${viewport.width}×${viewport.height}`,
      async () => {
        await page
          .getByRole("button", { name: "Make yourself at home", exact: true })
          .click();
        await expect(
          page.getByRole("dialog", {
            name: "Make yourself at home",
            exact: true,
          }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Close dialog", exact: true })
          .click();
      },
    );
  }

  const voiceContext = await browser.newContext({
    viewport: { width: 1024, height: 768 },
  });
  await voiceContext.addInitScript(() => {
    localStorage.setItem("kin-v1-speech", "false");
    class MockRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult = null;
      onerror = null;
      onend = null;
      start() {
        setTimeout(() => {
          const result = [{ transcript: "Add blueberries to shopping" }];
          result.isFinal = true;
          this.onresult?.({ resultIndex: 0, results: [result] });
          this.onend?.();
        }, 30);
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    window.SpeechRecognition = MockRecognition;
    window.webkitSpeechRecognition = MockRecognition;
  });
  const voicePage = await voiceContext.newPage();
  activePage = voicePage;
  voicePage.on("pageerror", (error) => errors.push(error.message));
  await voicePage.goto(baseURL);
  await check(
    "A simulated final speech transcript changes actual shopping state",
    async () => {
      await openVoice(voicePage);
      await voicePage
        .getByRole("button", { name: "Start listening", exact: true })
        .click();
      await expect(voicePage.locator(".voice-reply")).toContainText(
        "Added blueberries",
      );
      await closeVoice(voicePage);
      await navigate(voicePage, "Shopping list");
      await expect(
        voicePage.getByRole("button", {
          name: "Check off Blueberries",
          exact: true,
        }),
      ).toBeVisible();
      assert.ok(
        (await storage(voicePage, "shopping")).some(
          (item) => item.name === "Blueberries",
        ),
      );
    },
  );
  await check("No browser JavaScript errors occurred", async () =>
    assert.deepEqual(errors, []),
  );
  console.log(
    `\nPassed ${assertions} browser checks. Physical microphone/service access was not tested.`,
  );
} catch (error) {
  console.error(
    `\nBrowser smoke failed after ${assertions} passing checks:\n`,
    error,
  );
  if (activePage && !activePage.isClosed()) {
    await mkdir("/tmp/kin-test-artifacts", { recursive: true });
    await activePage
      .screenshot({
        path: "/tmp/kin-test-artifacts/smoke-failure.png",
        fullPage: true,
      })
      .catch(() => {});
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
