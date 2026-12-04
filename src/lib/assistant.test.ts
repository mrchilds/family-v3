import { describe, expect, it } from "vitest";
import { interpretCommand, type AssistantContext } from "./assistant";

const context: AssistantContext = {
  today: "2026-12-04",
  shopping: [
    { id: "milk", name: "Milk", checked: false, category: "Dairy & eggs" },
  ],
  tasks: [
    {
      id: "ella-homework",
      title: "Finish homework",
      personId: "ella",
      done: false,
    },
    { id: "leo-bag", title: "Pack school bag", personId: "leo", done: false },
  ],
  events: [
    {
      id: "dinner",
      title: "Family dinner",
      time: "18:00",
      date: "2026-12-04",
      personIds: ["alex", "jamie", "ella", "leo"],
      kind: "family",
    },
    {
      id: "school",
      title: "School run",
      time: "08:30",
      date: "2026-12-04",
      personIds: ["alex", "ella", "leo"],
      kind: "school",
    },
    {
      id: "tomorrow",
      title: "Swimming",
      time: "10:00",
      date: "2026-12-05",
      personIds: ["leo"],
      kind: "activity",
    },
  ],
};

describe("local family assistant", () => {
  it("adds several shopping items and avoids existing and repeated items", () => {
    const result = interpretCommand(
      "Add bananas, milk and bananas to the shopping list",
      context,
    );
    expect(result.action?.type).toBe("add-shopping");
    if (result.action?.type !== "add-shopping")
      throw new Error("Expected a shopping action");
    expect(result.action.items.map((item) => item.name)).toEqual(["Bananas"]);
    expect(result.action.items[0]).toMatchObject({
      checked: false,
      category: "Fruit & veg",
    });
    expect(result.reply).toContain("bananas");
    expect(context.shopping).toHaveLength(1);
  });

  it("does not add duplicate pending groceries, but allows replenishing checked items", () => {
    expect(
      interpretCommand("Add milk to shopping", context).action,
    ).toBeUndefined();
    const result = interpretCommand("Add milk to shopping", {
      ...context,
      shopping: [{ ...context.shopping[0], checked: true }],
    });
    expect(result.action?.type).toBe("add-shopping");
  });

  it("assigns a reminder to a child with a parsed time", () => {
    const result = interpretCommand(
      "Remind Leo to pack his PE kit at 8",
      context,
    );
    expect(result.action).toMatchObject({
      type: "add-task",
      task: {
        personId: "leo",
        title: "Pack his PE kit",
        done: false,
        time: "08:00",
      },
    });
    expect(result.reply).toContain("dashboard");
  });

  it("handles adult aliases and afternoon times", () => {
    expect(
      interpretCommand("Remind me to start dinner at 5:30pm", context).action,
    ).toMatchObject({
      type: "add-task",
      task: { personId: "alex", title: "Start dinner", time: "17:30" },
    });
    expect(
      interpretCommand("Ask Mum to get bread at 12am", context).action,
    ).toMatchObject({
      type: "add-task",
      task: { personId: "jamie", time: "00:00" },
    });
  });

  it("rejects invalid times rather than saving a broken reminder", () => {
    expect(
      interpretCommand("Remind Leo to pack his bag at 28:99", context).action,
    ).toBeUndefined();
    expect(
      interpretCommand("Remind Leo to pack his bag at 16pm", context).action,
    ).toBeUndefined();
  });

  it("marks the matching homework complete without mutating context", () => {
    const result = interpretCommand("Mark homework done", context);
    expect(result.action).toEqual({
      type: "complete-task",
      taskId: "ella-homework",
    });
    expect(context.tasks[0].done).toBe(false);
  });

  it("asks for a person when a task is ambiguous", () => {
    const both = {
      ...context,
      tasks: [
        ...context.tasks,
        {
          id: "leo-homework",
          title: "Finish homework",
          personId: "leo" as const,
          done: false,
        },
      ],
    };
    expect(interpretCommand("Mark homework done", both).action).toBeUndefined();
    expect(interpretCommand("Mark Ella’s homework done", both).action).toEqual({
      type: "complete-task",
      taskId: "ella-homework",
    });
  });

  it("answers today using the actual calendar, in chronological order", () => {
    const result = interpretCommand("What’s on today?", context);
    expect(result.reply).toContain(
      "School run at 8:30am; Family dinner at 6pm",
    );
    expect(result.reply).not.toContain("Swimming");
    expect(result.action).toEqual({ type: "navigate", page: "today" });
  });

  it("adds a dated calendar event with a parsed 12-hour time", () => {
    const result = interpretCommand("Add swimming tomorrow at 4pm", context);
    expect(result.action).toMatchObject({
      type: "add-event",
      event: {
        title: "Swimming",
        date: "2026-12-05",
        time: "16:00",
        kind: "family",
      },
    });
  });

  it("does not silently choose a time for calendar entries", () => {
    const result = interpretCommand(
      "Add swimming tomorrow to the calendar",
      context,
    );
    expect(result.action).toBeUndefined();
    expect(result.reply).toContain("What time");
  });

  it("offers the demo meal and navigates to meals", () => {
    const result = interpretCommand("What’s for dinner?", context);
    expect(result.reply).toContain("salmon rice bowls");
    expect(result.action).toEqual({ type: "navigate", page: "meals" });
  });

  it("supports navigation without treating it as a grocery addition", () => {
    expect(interpretCommand("Show the calendar", context).action).toEqual({
      type: "navigate",
      page: "calendar",
    });
    expect(interpretCommand("Open shopping", context).action).toEqual({
      type: "navigate",
      page: "shopping",
    });
  });

  it("reports the remaining jobs and handles empty lists", () => {
    expect(interpretCommand("What jobs are left?", context).reply).toContain(
      "2 little jobs left",
    );
    expect(
      interpretCommand("What’s on today?", { ...context, events: [] }).reply,
    ).toContain("calendar is clear");
    expect(
      interpretCommand("What is on the shopping list?", {
        ...context,
        shopping: [],
      }).reply,
    ).toContain("shopping list is clear");
  });

  it("does not claim unsupported actions or external AI access", () => {
    const result = interpretCommand("Text Mum that I am running late", context);
    expect(result.action).toBeUndefined();
    expect(result.reply).toContain("can’t send messages");
    expect(interpretCommand("Tell me a story", context).reply).toContain(
      "local demo assistant",
    );
    expect(
      interpretCommand("Can you email the shopping list to Mum?", context)
        .action,
    ).toBeUndefined();
    expect(
      interpretCommand("Book a dentist appointment on the calendar", context)
        .reply,
    ).toContain("can’t send messages");
  });

  it("adds family notes through several natural voice commands without claiming delivery", () => {
    for (const command of [
      "Leave a note: Pizza night on Saturday",
      "Add a family note saying Pizza night on Saturday",
      "Tell the family Pizza night on Saturday",
    ]) {
      const result = interpretCommand(command, context);
      expect(result.action).toMatchObject({
        type: "add-note",
        note: { text: "Pizza night on Saturday", from: "Alex", color: "green" },
      });
      expect(result.reply).toContain("this browser");
      expect(result.reply).toContain("haven’t sent anyone a message");
    }
  });

  it("stores a note as a note even when its text mentions external actions", () => {
    const result = interpretCommand(
      "Leave a note: Call Grandma on Sunday",
      context,
    );
    expect(result.action).toMatchObject({
      type: "add-note",
      note: { text: "Call Grandma on Sunday" },
    });
    expect(
      interpretCommand("Remind me to call Grandma at 6pm", context).action,
    ).toMatchObject({
      type: "add-task",
      task: { title: "Call Grandma", time: "18:00" },
    });
  });

  it("asks for content instead of adding a blank note or a grocery named note", () => {
    const result = interpretCommand("Add a family note", context);
    expect(result.action).toBeUndefined();
    expect(result.reply).toContain("What would you like");
  });

  it("uses a supplied dashboard clock for the next event, independent of the system clock", () => {
    const result = interpretCommand("What’s next?", {
      ...context,
      nowTime: "14:45",
    });
    expect(result.reply).toContain("Next up: Family dinner at 6pm");
    expect(result.reply).not.toContain("School run");
    expect(
      interpretCommand("What’s next?", { ...context, nowTime: "20:00" }).reply,
    ).toContain("no more events");
    expect(
      interpretCommand("What’s next?", { ...context, nowTime: "08:30" }).reply,
    ).toContain("School run at 8:30am");
  });

  it("handles empty input without making changes", () => {
    expect(interpretCommand("   ", context).action).toBeUndefined();
  });
});
