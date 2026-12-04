import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  Heart,
  House,
  Leaf,
  ListChecks,
  Mic,
  Plus,
  Settings2,
  ShoppingBasket,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Users,
  Utensils,
  Volume2,
  X,
} from "lucide-react";
import {
  DEMO_DATE,
  initialEvents,
  initialShopping,
  initialTasks,
  meals,
  people,
} from "./data";
import {
  interpretCommand,
  type FamilyEvent,
  type FamilyTask,
  type PersonId,
  type ShoppingItem,
} from "./lib/assistant";
import VoiceAssistant from "./components/VoiceAssistant";

type Page = "today" | "calendar" | "routines" | "shopping" | "meals" | "family";
type ModalType = "event" | "task" | "shopping" | "settings" | null;
type Note = { id: string; text: string; from: string; color: string };
const navigation: { id: Page; label: string; icon: typeof House }[] = [
  { id: "today", label: "Today", icon: House },
  { id: "calendar", label: "Family calendar", icon: CalendarDays },
  { id: "routines", label: "Routines & jobs", icon: ListChecks },
  { id: "shopping", label: "Shopping list", icon: ShoppingBasket },
  { id: "meals", label: "Meal planner", icon: Utensils },
  { id: "family", label: "Family space", icon: Heart },
];

function useSaved<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(`kin-v1-${key}`);
      return saved ? (JSON.parse(saved) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`kin-v1-${key}`, JSON.stringify(value));
    } catch {
      /* Storage can be disabled in private browsing. */
    }
  }, [key, value]);
  return [value, setValue] as const;
}
const uid = () =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
const timeLabel = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}`;
};
const person = (id: PersonId) => people.find((p) => p.id === id)!;

function Avatar({
  id,
  small = false,
  className = "",
}: {
  id: PersonId;
  small?: boolean;
  className?: string;
}) {
  const p = person(id);
  return (
    <span
      className={`avatar ${p.color} ${small ? "avatar-small" : ""} ${className}`}
      title={p.name}
      aria-label={p.name}
    >
      {p.initial}
    </span>
  );
}
function AvatarStack({ ids }: { ids: PersonId[] }) {
  return (
    <div className="avatar-stack">
      {ids.map((id) => (
        <Avatar key={id} id={id} small />
      ))}
    </div>
  );
}
function SectionHeading({
  title,
  icon: Icon,
  action,
  onAction,
  label,
}: {
  title: string;
  icon: typeof House;
  action?: string;
  onAction?: () => void;
  label?: string;
}) {
  return (
    <div className="section-heading">
      <h2>
        <Icon size={19} strokeWidth={1.65} />
        {title}
      </h2>
      {action && (
        <button
          className="text-button"
          aria-label={label || action}
          onClick={onAction}
        >
          {action}
          <ArrowRight size={15} />
        </button>
      )}
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("today");
  const [tasks, setTasks] = useSaved<FamilyTask[]>("tasks", initialTasks);
  const [events, setEvents] = useSaved<FamilyEvent[]>("events", initialEvents);
  const [shopping, setShopping] = useSaved<ShoppingItem[]>(
    "shopping",
    initialShopping,
  );
  const [notes, setNotes] = useSaved<Note[]>("notes", [
    {
      id: "n1",
      text: "Pizza, a film, and absolutely no plans. Saturday night?",
      from: "Jamie",
      color: "yellow",
    },
    {
      id: "n2",
      text: "I got a star in my spelling test! ⭐",
      from: "Leo",
      color: "pink",
    },
  ]);
  const [speechEnabled, setSpeechEnabled] = useSaved("speech", true);
  const [nudges, setNudges] = useSaved<string[]>("nudges", []);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [modal, setModal] = useState<ModalType>(null);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [selectedPerson, setSelectedPerson] = useState<PersonId | "all">("all");
  const [selectedDate, setSelectedDate] = useState(DEMO_DATE);
  const [calendarOffset, setCalendarOffset] = useState(0);
  const [mealIndex, setMealIndex] = useState(4);
  const [noteInput, setNoteInput] = useState("");
  const [shoppingInput, setShoppingInput] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formPerson, setFormPerson] = useState<PersonId>("leo");
  const [formTime, setFormTime] = useState("16:00");
  const [formDate, setFormDate] = useState(DEMO_DATE);
  const [formLocation, setFormLocation] = useState("");
  const [formCategory, setFormCategory] = useState("Other");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4200);
  };
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  const navigate = (next: Page) => {
    setPage(next);
    setSelectedPerson("all");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const toggleTask = (id: string) => {
    setTasks((old) =>
      old.map((task) =>
        task.id === id ? { ...task, done: !task.done } : task,
      ),
    );
  };
  const toggleShopping = (id: string) =>
    setShopping((old) =>
      old.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    );
  const openModal = (type: ModalType) => {
    setFormTitle("");
    setFormLocation("");
    if (type === "event")
      setFormDate(page === "calendar" ? selectedDate : DEMO_DATE);
    setModal(type);
  };
  const changeCalendarWeek = (offset: number) => {
    const weekday = (new Date(`${selectedDate}T12:00:00Z`).getUTCDay() + 6) % 7;
    setCalendarOffset(offset);
    setSelectedDate(
      new Date(Date.UTC(2026, 10, 30 + weekday + offset * 7))
        .toISOString()
        .slice(0, 10),
    );
  };
  const addShopping = (names: string[]) => {
    const existing = new Set(
      shopping.filter((s) => !s.checked).map((s) => s.name.toLowerCase()),
    );
    const additions = names
      .map((n) => n.trim())
      .filter((n) => n && !existing.has(n.toLowerCase()));
    setShopping((old) => [
      ...old,
      ...additions.map((name) => ({
        id: uid(),
        name,
        category: "Other",
        checked: false,
      })),
    ]);
    return additions.length;
  };
  const executeCommand = (input: string): string => {
    const result = interpretCommand(input, {
      tasks,
      events,
      shopping,
      today: DEMO_DATE,
      nowTime: "14:45",
    });
    if (result.action) {
      const action = result.action;
      if (action.type === "add-shopping")
        setShopping((old) => [...old, ...action.items]);
      if (action.type === "add-task") setTasks((old) => [...old, action.task]);
      if (action.type === "add-event")
        setEvents((old) => [...old, action.event]);
      if (action.type === "complete-task")
        setTasks((old) =>
          old.map((t) => (t.id === action.taskId ? { ...t, done: true } : t)),
        );
      if (action.type === "add-note") {
        setNotes((old) => [...old, action.note]);
        navigate("family");
      }
      if (action.type === "navigate") navigate(action.page);
    }
    return result.reply;
  };
  const submitForm = (event: React.FormEvent) => {
    event.preventDefault();
    const title = formTitle.trim();
    if (!title) return;
    if (modal === "event") {
      setEvents((old) => [
        ...old,
        {
          id: uid(),
          title,
          time: formTime,
          date: formDate,
          personIds: [formPerson],
          location: formLocation.trim(),
          kind: "family",
        },
      ]);
      notify("A new plan, all in one place.");
    }
    if (modal === "task") {
      setTasks((old) => [
        ...old,
        { id: uid(), title, personId: formPerson, done: false, time: formTime },
      ]);
      notify(`Added to ${person(formPerson).name}’s routine.`);
    }
    if (modal === "shopping") {
      setShopping((old) => [
        ...old,
        {
          id: uid(),
          name: title,
          quantity: formLocation.trim() || undefined,
          category: formCategory,
          checked: false,
        },
      ]);
      notify(`${title} is on the list.`);
    }
    setModal(null);
  };
  const dayEvents = events
    .filter((e) => e.date === DEMO_DATE)
    .sort((a, b) => a.time.localeCompare(b.time));
  const childrenTasks = tasks.filter(
    (t) => t.personId === "ella" || t.personId === "leo",
  );
  const completedCount = childrenTasks.filter((t) => t.done).length;
  const remainingShopping = shopping.filter((s) => !s.checked);
  const tonight = meals[mealIndex];
  const nudgeSaved = nudges.includes("football");
  const footballReady = Boolean(tasks.find((t) => t.id === "t3")?.done);
  const addNudge = () => {
    setNudges((old) => [...new Set([...old, "football"])]);
    notify("Kit reminder pinned to Leo’s routine.");
  };

  const eventList = (list: FamilyEvent[], compact = false) => (
    <div className={`event-list ${compact ? "compact" : ""}`}>
      {list.length ? (
        list.map((event, index) => (
          <div
            className={`event-row ${event.time < "15:00" && event.date === DEMO_DATE ? "event-past" : ""}`}
            key={event.id}
          >
            <div className="event-time">
              {timeLabel(event.time)}
              <span>{Number(event.time.slice(0, 2)) >= 12 ? "pm" : "am"}</span>
            </div>
            <div className={`timeline-dot ${event.kind}`} />
            <div className="event-description">
              <h3>
                {event.title}
                {index === 1 && compact && (
                  <span className="next-label">UP NEXT</span>
                )}
              </h3>
              <p>
                {event.location ||
                  `${event.personIds.map((id) => person(id).name).join(" & ")}`}
              </p>
            </div>
            <AvatarStack ids={event.personIds} />
          </div>
        ))
      ) : (
        <div className="empty-state">
          <Coffee size={30} />
          <h3>A little breathing room.</h3>
          <p>No plans here yet. Keep it that way, or add something lovely.</p>
        </div>
      )}
    </div>
  );

  const routineCard = (id: PersonId, expanded = false) => {
    const p = person(id);
    const list = tasks.filter((t) => t.personId === id);
    const done = list.filter((t) => t.done).length;
    return (
      <div className={`routine-person ${p.color}`} key={id}>
        <div className="routine-person-header">
          <Avatar id={id} />
          <div>
            <h3>
              {p.name}
              <span>{p.label}</span>
            </h3>
            <p>
              {done === list.length && list.length
                ? "Look at you go! All done."
                : `${done} of ${list.length} little wins`}
            </p>
          </div>
          <span
            className="progress-ring"
            style={
              {
                "--progress": `${list.length ? (done / list.length) * 100 : 0}%`,
              } as React.CSSProperties
            }
          >
            {done}
            <span>/{list.length}</span>
          </span>
        </div>
        <div className="routine-items">
          {list.map((t) => (
            <button
              key={t.id}
              className={`routine-task ${t.done ? "is-done" : ""}`}
              onClick={() => toggleTask(t.id)}
              aria-pressed={t.done}
              aria-label={`${t.done ? "Undo" : "Complete"} ${t.title} for ${p.name}`}
            >
              <span className="check-box">
                {t.done && <Check size={13} strokeWidth={2.7} />}
              </span>
              <span>{t.title}</span>
              {expanded && t.time && <time>{timeLabel(t.time)}</time>}
            </button>
          ))}
        </div>
        {id === "leo" && nudgeSaved && (
          <div className="pinned-nudge">
            <Bell size={13} /> Kit before kick-off · pinned reminder
          </div>
        )}
        {expanded && (
          <button
            className="routine-add"
            onClick={() => {
              setFormPerson(id);
              openModal("task");
            }}
          >
            <Plus size={15} /> Add a little job
          </button>
        )}
      </div>
    );
  };

  const shoppingList = (full = false) => (
    <div className={`shopping-items ${full ? "full-shopping" : ""}`}>
      {(full ? shopping : remainingShopping.slice(0, 3)).map((item) => (
        <div
          key={item.id}
          className={`shopping-row ${item.checked ? "is-done" : ""}`}
        >
          <button
            onClick={() => toggleShopping(item.id)}
            className="shopping-check"
            aria-label={`${item.checked ? "Uncheck" : "Check off"} ${item.name}`}
            aria-pressed={item.checked}
          >
            {item.checked && <Check size={14} />}
          </button>
          <div>
            <span>{item.name}</span>
            {full && <small>{item.quantity || item.category}</small>}
          </div>
          {!full && <span className="item-quantity">{item.quantity}</span>}
          {full && (
            <button
              className="delete-item icon-button"
              onClick={() =>
                setShopping((old) => old.filter((s) => s.id !== item.id))
              }
              aria-label={`Remove ${item.name}`}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button
          className="brand"
          onClick={() => navigate("today")}
          aria-label="kin home"
        >
          <span className="brand-icon">
            <House size={25} strokeWidth={1.5} />
            <span />
          </span>
          <span>
            kin<span className="brand-dot">.</span>
          </span>
        </button>
        <span className="brand-tagline">A LITTLE MORE FAMILY.</span>
        <div className="family-select">
          <div className="family-mark">
            <Sprout size={21} />
          </div>
          <div>
            <strong>The Childs family</strong>
            <span>Our little corner of the world</span>
          </div>
          <ChevronDown size={14} />
        </div>
        <div className="nav-eyebrow">YOUR FAMILY HQ</div>
        <nav aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${page === id ? "active" : ""}`}
              aria-label={label}
              title={label}
              aria-current={page === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={20} strokeWidth={1.7} />
              <span>{label}</span>
              {id === "shopping" && (
                <span className="nav-count">{remainingShopping.length}</span>
              )}
              {id === "today" && page === id && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-quote">
            <span className="small-sparkle">✳</span>
            <p>
              Less on your mind.
              <br />
              More in your moments.
            </p>
            <span>That’s the kin way.</span>
          </div>
          <button
            className="sidebar-settings"
            onClick={() => openModal("settings")}
          >
            <Settings2 size={18} /> Make yourself at home
          </button>
          <div className="sidebar-profile">
            <Avatar id="alex" />
            <div>
              <strong>Hey, Alex</strong>
              <span>Home is a team sport.</span>
            </div>
            <Heart size={16} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-date">
            <Sun size={18} />
            <span>Friday, 4 December</span>
            <span className="demo-chip">DEMO DAY</span>
          </div>
          <div className="topbar-right">
            <span className="home-status">
              <span /> A good day to be home
            </span>
            <button
              className={`notification-button icon-button ${notificationOpen ? "selected" : ""}`}
              onClick={() => setNotificationOpen(!notificationOpen)}
              aria-label="Family notifications"
              aria-expanded={notificationOpen}
            >
              <Bell size={20} />
              <span />
            </button>
            <button
              className="family-avatar-button"
              onClick={() => navigate("family")}
              aria-label="Meet the family"
            >
              <AvatarStack ids={["alex", "jamie", "ella", "leo"]} />
            </button>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {page === "today"
                  ? "TOGETHER IS A GOOD PLACE TO BE"
                  : "A LITTLE LESS TO KEEP IN YOUR HEAD"}
              </div>
              <h1>
                {
                  {
                    today: "Good afternoon, family",
                    calendar: "All our plans, together",
                    routines: "Little jobs. Big life skills.",
                    shopping: "Never forget the milk",
                    meals: "Good food, less thinking",
                    family: "Our favourite little team",
                  }[page]
                }
                <span className="heading-period">.</span>
              </h1>
              <p>
                {
                  {
                    today: "A little less juggling. A little more living.",
                    calendar:
                      "Who, what, where. A little clarity for the whole crew.",
                    routines:
                      "Building independence, one little win at a time.",
                    shopping:
                      "One shared list. Fewer trips. Everyone can chip in.",
                    meals: "The answer to “what’s for dinner?” is right here.",
                    family:
                      "The big moments, the tiny wins, and the people who make it home.",
                  }[page]
                }
              </p>
            </div>
            {page === "today" ? (
              <div
                className="weather"
                title="Illustrative weather for the demo"
              >
                <Sun size={34} strokeWidth={1.3} />
                <div>
                  <strong>14°</strong>
                  <span>A little sunshine</span>
                </div>
              </div>
            ) : (
              <button
                className="button button-primary page-action"
                onClick={() =>
                  page === "family" || page === "meals"
                    ? setVoiceOpen(true)
                    : openModal(
                        page === "calendar"
                          ? "event"
                          : page === "shopping"
                            ? "shopping"
                            : "task",
                      )
                }
              >
                {page === "family" || page === "meals" ? (
                  <Mic size={17} />
                ) : (
                  <Plus size={17} />
                )}{" "}
                {page === "calendar"
                  ? "Add a plan"
                  : page === "shopping"
                    ? "Add an item"
                    : page === "routines"
                      ? "Add a job"
                      : "Talk to kin"}
              </button>
            )}
          </div>

          {page === "today" && (
            <>
              <div className="hero-grid">
                <section className="welcome-card">
                  <div className="welcome-copy">
                    <span className="pill">
                      <Sprout size={13} /> A LITTLE HELP GOES A LONG WAY
                    </span>
                    <h2>
                      Room for the
                      <br />
                      <em>good stuff.</em>
                    </h2>
                    <p>
                      Let’s get the everyday sorted.
                      <br />
                      You’ve got memories to make.
                    </p>
                    <button
                      className="button button-primary"
                      onClick={() => setVoiceOpen(true)}
                    >
                      <Mic size={17} /> Talk to kin{" "}
                      <span className="button-divider" />
                      <span className="voice-waves">
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    </button>
                    <span className="voice-caption">
                      No typing. Just say what’s on your mind.
                    </span>
                  </div>
                  <img
                    className="garden-illustration"
                    src="/family-garden.svg"
                    alt="A peaceful garden with a little home, bicycle, and someone tending the plants"
                  />
                </section>
                <section className="heads-up-card">
                  <div className="heads-up-label">
                    <Sparkles size={16} />
                    <span>A LITTLE HEADS-UP</span>
                    <span className="ai-badge">KIN</span>
                  </div>
                  <div className="heads-up-art">
                    <span>{footballReady ? "🌿" : "⚽"}</span>
                    <span className="little-star">✦</span>
                    <span className="art-dots">···</span>
                  </div>
                  <h2>
                    {footballReady
                      ? "One less scramble."
                      : "Kit before kick-off."}
                  </h2>
                  <p>
                    {footballReady
                      ? "Leo’s kit is packed. That’s one less thing between your family and a good afternoon."
                      : "Leo’s football is at 4pm. A packed kit now means one less last-minute scramble."}
                  </p>
                  <button
                    className={`nudge-button ${nudgeSaved && !footballReady ? "saved" : ""}`}
                    onClick={
                      footballReady ? () => navigate("routines") : addNudge
                    }
                    disabled={nudgeSaved && !footballReady}
                  >
                    {footballReady || nudgeSaved ? (
                      <Check size={15} />
                    ) : (
                      <Bell size={15} />
                    )}{" "}
                    {footballReady
                      ? "See their little wins"
                      : nudgeSaved
                        ? "Nudge added to Leo’s routine"
                        : "Add a gentle nudge"}{" "}
                    {(!nudgeSaved || footballReady) && <ArrowRight size={15} />}
                  </button>
                  <span className="insight-footnote">
                    A helpful thought, based on your day
                  </span>
                </section>
              </div>

              <div className="dashboard-grid">
                <section className="card calendar-card">
                  <SectionHeading
                    title="The shape of today"
                    icon={CalendarDays}
                    action="View calendar"
                    onAction={() => navigate("calendar")}
                  />
                  <div className="calendar-subheading">
                    <span>FRIDAY, 4 DECEMBER</span>
                    <span className="subtle-count">
                      {dayEvents.length} plans, one team
                    </span>
                  </div>
                  {eventList(dayEvents, true)}
                  <button
                    className="bottom-link"
                    onClick={() => openModal("event")}
                  >
                    <Plus size={16} /> Add something to today
                  </button>
                </section>
                <section className="card routine-card">
                  <SectionHeading
                    title="Their little wins"
                    icon={Sprout}
                    action="All routines"
                    onAction={() => navigate("routines")}
                  />
                  <p className="section-subtitle">
                    A little more independent, every day.
                  </p>
                  <div className="children-routines">
                    {routineCard("leo")}
                    {routineCard("ella")}
                  </div>
                  <div className="routine-footer">
                    <span className="celebration-icon">✧</span>
                    <span>
                      <strong>{completedCount} little wins</strong> in the bag
                      today
                    </span>
                    <span className="mini-progress">
                      <i
                        style={{
                          width: `${(completedCount / childrenTasks.length) * 100}%`,
                        }}
                      />
                    </span>
                  </div>
                </section>
              </div>

              <div className="bottom-grid">
                <section className="card dinner-card">
                  <SectionHeading
                    title="Around the table"
                    icon={Utensils}
                    action="The week"
                    onAction={() => navigate("meals")}
                  />
                  <div className="dinner-content">
                    <div className="meal-illustration">
                      <span className="meal-plate">🥗</span>
                      <span className="meal-leaf">
                        <Leaf size={21} />
                      </span>
                    </div>
                    <div>
                      <span className="eyebrow">TONIGHT · 6:30 PM</span>
                      <h3>Salmon rice bowls</h3>
                      <p>Colourful, quick, everyone’s happy.</p>
                      <span className="meal-time">
                        <Clock3 size={12} /> 25 min <span>·</span>{" "}
                        <Users size={12} /> All 4 of us
                      </span>
                    </div>
                  </div>
                </section>
                <section className="card shopping-card">
                  <SectionHeading
                    title="While you’re out"
                    icon={ShoppingBasket}
                    action="Full list"
                    onAction={() => navigate("shopping")}
                  />
                  {shoppingList()}
                  <button
                    className="shopping-voice"
                    onClick={() => setVoiceOpen(true)}
                  >
                    <Mic size={14} />
                    <span>“Add something to the shopping list”</span>
                    <Plus size={15} />
                  </button>
                </section>
                <section className="family-note">
                  <div className="note-heading">
                    <Heart size={17} />
                    <span>A NOTE FROM JAMIE</span>
                    <span className="note-pin" />
                  </div>
                  <p>
                    Pizza, a film, and absolutely
                    <br />
                    no plans. Saturday night?
                  </p>
                  <div className="note-bottom">
                    <span>
                      Our kind of busy. <Heart size={12} />
                    </span>
                    <button
                      onClick={() => navigate("family")}
                      aria-label="Open family notes"
                    >
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </section>
              </div>
              <div className="page-footer">
                <span>
                  <Sprout size={14} /> You don’t have to remember everything.
                  That’s why we’re here.
                </span>
                <span>Made for your kind of family.</span>
              </div>
            </>
          )}

          {page === "calendar" && (
            <section className="card calendar-full">
              <div className="calendar-toolbar">
                <div>
                  <h2>
                    {calendarOffset === 0
                      ? "30 November – 6 December"
                      : calendarOffset > 0
                        ? "7 – 13 December"
                        : "23 – 29 November"}
                    <span>2026</span>
                  </h2>
                  <p>A shared view of everyone’s everyday.</p>
                </div>
                <div className="calendar-controls">
                  <button
                    className="icon-button"
                    aria-label="Previous week"
                    disabled={calendarOffset === -1}
                    onClick={() => changeCalendarWeek(calendarOffset - 1)}
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <button
                    className="button button-light"
                    onClick={() => {
                      setCalendarOffset(0);
                      setSelectedDate(DEMO_DATE);
                    }}
                  >
                    This week
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Next week"
                    disabled={calendarOffset === 1}
                    onClick={() => changeCalendarWeek(calendarOffset + 1)}
                  >
                    <ChevronRight size={19} />
                  </button>
                </div>
              </div>
              <div className="week-strip">
                {Array.from({ length: 7 }, (_, i) => {
                  const date = new Date(
                    Date.UTC(2026, 10, 30 + i + calendarOffset * 7),
                  );
                  const dateKey = date.toISOString().slice(0, 10);
                  return (
                    <button
                      key={dateKey}
                      onClick={() => setSelectedDate(dateKey)}
                      className={`week-day ${selectedDate === dateKey ? "selected" : ""}`}
                    >
                      <span>
                        {date.toLocaleDateString("en-GB", {
                          weekday: "short",
                          timeZone: "UTC",
                        })}
                      </span>
                      <strong>{date.getUTCDate()}</strong>
                      <div>
                        {events.some((e) => e.date === dateKey) && <i />}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="filter-bar">
                <button
                  className={`filter-chip ${selectedPerson === "all" ? "selected" : ""}`}
                  onClick={() => setSelectedPerson("all")}
                >
                  <Users size={14} /> Everyone
                </button>
                {people.map((p) => (
                  <button
                    className={`filter-chip ${selectedPerson === p.id ? "selected" : ""}`}
                    key={p.id}
                    onClick={() => setSelectedPerson(p.id)}
                  >
                    <Avatar id={p.id} small />
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="selected-date-label">
                {new Date(`${selectedDate}T12:00:00Z`).toLocaleDateString(
                  "en-GB",
                  {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  },
                )}
              </div>
              {eventList(
                events
                  .filter(
                    (e) =>
                      e.date === selectedDate &&
                      (selectedPerson === "all" ||
                        e.personIds.includes(selectedPerson)),
                  )
                  .sort((a, b) => a.time.localeCompare(b.time)),
              )}
              <button
                className="bottom-link"
                onClick={() => {
                  setFormDate(selectedDate);
                  openModal("event");
                }}
              >
                <Plus size={16} /> Make a new plan
              </button>
            </section>
          )}

          {page === "routines" && (
            <>
              <div className="routine-summary">
                <div className="routine-summary-icon">
                  <Sprout size={29} />
                </div>
                <div>
                  <h2>A little less “have you done it?”</h2>
                  <p>
                    Tap a job to celebrate a win. The children can take it from
                    here.
                  </p>
                </div>
                <div className="summary-counter">
                  <strong>{completedCount}</strong>
                  <span>little wins today</span>
                </div>
              </div>
              <div className="expanded-routines">
                {routineCard("leo", true)}
                {routineCard("ella", true)}
              </div>
              <div className="section-heading adult-heading">
                <h2>
                  <Users size={19} /> The grown-up list
                </h2>
                <span className="muted">Because we’re all on the team.</span>
              </div>
              <div className="expanded-routines adult-routines">
                {routineCard("alex", true)}
                {routineCard("jamie", true)}
              </div>
              <div className="calm-info">
                <Bell size={18} />
                <p>
                  Routines are visible on this screen. Tap “Talk to kin” to add
                  a reminder by voice. Background alerts and individual devices
                  need a connected notification service.
                </p>
              </div>
            </>
          )}

          {page === "shopping" && (
            <div className="shopping-page-grid">
              <section className="card">
                <SectionHeading title="The family list" icon={ShoppingBasket} />
                <div className="shopping-summary">
                  <span>{remainingShopping.length} things to pick up</span>
                  <button
                    className="text-button"
                    disabled={!shopping.some((s) => s.checked)}
                    onClick={() => {
                      setShopping((old) => old.filter((s) => !s.checked));
                      notify("All checked-off items cleared.");
                    }}
                  >
                    <CheckCheck size={15} /> Clear picked up
                  </button>
                </div>
                <form
                  className="inline-add"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const count = addShopping(shoppingInput.split(","));
                    setShoppingInput("");
                    notify(
                      count
                        ? "Added to the family list."
                        : "Already on your list.",
                    );
                  }}
                >
                  <Plus size={18} />
                  <input
                    value={shoppingInput}
                    onChange={(e) => setShoppingInput(e.target.value)}
                    placeholder="Add a little something…"
                    aria-label="Shopping item"
                    required
                  />
                  <button className="button button-primary" type="submit">
                    Add
                  </button>
                </form>
                {shopping.length ? (
                  shoppingList(true)
                ) : (
                  <div className="empty-state">
                    <ShoppingBasket size={35} />
                    <h3>All stocked up.</h3>
                    <p>Add something by voice whenever you remember it.</p>
                  </div>
                )}
                <div className="list-footer">
                  <Check size={15} /> Changes are saved on this device.
                </div>
              </section>
              <aside>
                <div className="voice-prompt-card">
                  <Mic size={29} />
                  <h2>
                    Hands full?
                    <br />
                    Just say it.
                  </h2>
                  <p>“Add bananas and milk to our shopping list.”</p>
                  <button
                    className="button button-primary"
                    onClick={() => setVoiceOpen(true)}
                  >
                    <Mic size={16} /> Talk to kin
                  </button>
                </div>
                <div className="shopping-meal-tip">
                  <Sprout size={20} />
                  <h3>Dinner, taken care of.</h3>
                  <p>
                    Add tonight’s ingredients in one tap. We’ll leave out
                    anything already on the list.
                  </p>
                  <button
                    className="text-button"
                    onClick={() => {
                      const count = addShopping(meals[4].ingredients);
                      notify(
                        count
                          ? `${count} ingredients added for salmon rice bowls.`
                          : "You’ve already got tonight’s ingredients on the list.",
                      );
                    }}
                  >
                    Add tonight’s ingredients <Plus size={15} />
                  </button>
                </div>
              </aside>
            </div>
          )}

          {page === "meals" && (
            <>
              <div className="meal-week">
                {meals.map((meal, i) => (
                  <button
                    key={meal.day}
                    className={`meal-day ${mealIndex === i ? "selected" : ""}`}
                    onClick={() => setMealIndex(i)}
                  >
                    <span>
                      {meal.day}
                      <small>{meal.date}</small>
                    </span>
                    <div className="meal-emoji">{meal.emoji}</div>
                    <strong>{meal.name}</strong>
                    {i === 4 && <span className="tonight-label">TONIGHT</span>}
                  </button>
                ))}
              </div>
              <section className="meal-detail">
                <div className="meal-large-art">
                  <div>{tonight.emoji}</div>
                  <span>GOOD FOOD. GOOD COMPANY.</span>
                </div>
                <div className="meal-detail-copy">
                  <span className="pill">
                    <Sprout size={13} />
                    {tonight.tag}
                  </span>
                  <h2>{tonight.name}</h2>
                  <p>
                    A little prep, a table full of good things. Make it your own
                    and let everyone lend a hand.
                  </p>
                  <div className="meal-detail-meta">
                    <span>
                      <Clock3 size={16} />
                      {tonight.time}
                    </span>
                    <span>
                      <Users size={16} />4 hungry people
                    </span>
                  </div>
                  <h3>On the shopping list</h3>
                  <div className="ingredient-tags">
                    {tonight.ingredients.map((i) => (
                      <span key={i}>{i}</span>
                    ))}
                  </div>
                  <button
                    className="button button-primary"
                    onClick={() => {
                      const count = addShopping(tonight.ingredients);
                      notify(
                        count
                          ? `${count} ingredients added to shopping.`
                          : "All ingredients are already on your list.",
                      );
                    }}
                  >
                    <ShoppingBasket size={16} /> Add ingredients to our list
                  </button>
                </div>
              </section>
              <div className="calm-info">
                <Sparkles size={18} />
                <p>
                  This is a sample meal plan. Dietary preferences, allergies,
                  and live AI meal generation aren’t connected yet.
                </p>
              </div>
            </>
          )}

          {page === "family" && (
            <>
              <div className="family-members">
                {people.map((p) => {
                  const list = tasks.filter((t) => t.personId === p.id);
                  const done = list.filter((t) => t.done).length;
                  return (
                    <section key={p.id} className={`member-card ${p.color}`}>
                      <Avatar id={p.id} />
                      <h2>{p.name}</h2>
                      <span>{p.label}</span>
                      <div>
                        <Sprout size={15} />
                        {done} little {done === 1 ? "win" : "wins"} today
                      </div>
                      <button
                        className="text-button"
                        onClick={() => {
                          navigate("routines");
                        }}
                      >
                        View routines <ArrowRight size={14} />
                      </button>
                    </section>
                  );
                })}
              </div>
              <div className="family-space-grid">
                <section className="card family-board">
                  <SectionHeading
                    title="On our fridge"
                    icon={Heart}
                    action="Say a note"
                    onAction={() => setVoiceOpen(true)}
                  />
                  <p className="section-subtitle">
                    The things that make us, us.
                  </p>
                  <div className="sticky-notes">
                    {notes.map((n) => (
                      <article className={`sticky-note ${n.color}`} key={n.id}>
                        <button
                          className="icon-button"
                          aria-label={`Remove note from ${n.from}`}
                          onClick={() =>
                            setNotes((old) =>
                              old.filter((item) => item.id !== n.id),
                            )
                          }
                        >
                          <X size={15} />
                        </button>
                        <p>{n.text}</p>
                        <span>With love, {n.from}</span>
                      </article>
                    ))}
                  </div>
                  <form
                    className="inline-add"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!noteInput.trim()) return;
                      setNotes((old) => [
                        ...old,
                        {
                          id: uid(),
                          text: noteInput.trim(),
                          from: "Alex",
                          color: "green",
                        },
                      ]);
                      setNoteInput("");
                      notify("A little note, pinned with love.");
                    }}
                  >
                    <Heart size={18} />
                    <input
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Leave a little love…"
                      aria-label="Family note"
                      required
                    />
                    <button className="button button-primary">Pin it</button>
                  </form>
                </section>
                <section className="together-card">
                  <House size={30} />
                  <span className="eyebrow">OUR NEXT LITTLE MOMENT</span>
                  <h2>
                    Same table.
                    <br />
                    All together.
                  </h2>
                  <p>
                    Dinner tonight, 6:30pm.
                    <br />
                    Good food, and “how was your day?”
                  </p>
                  <AvatarStack ids={["alex", "jamie", "ella", "leo"]} />
                  <button
                    className="text-button"
                    onClick={() => navigate("calendar")}
                  >
                    See our plans <ArrowRight size={15} />
                  </button>
                </section>
              </div>
            </>
          )}
        </div>
      </main>

      <button
        className="floating-voice"
        onClick={() => setVoiceOpen(true)}
        aria-label="Talk to kin"
      >
        <span className="floating-mic">
          <Mic size={19} />
        </span>
        <span>Talk to kin</span>
        <span className="floating-sparkle">✧</span>
      </button>
      {toast && (
        <div className="toast" role="status">
          <span>
            <Check size={17} />
          </span>
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {notificationOpen && (
        <div className="notification-popover">
          <div className="section-heading">
            <h2>
              <Bell size={18} /> A little heads-up
            </h2>
            <button
              className="icon-button"
              onClick={() => setNotificationOpen(false)}
              aria-label="Close notifications"
            >
              <X size={18} />
            </button>
          </div>
          <div className="notification-entry">
            <span className="notification-icon">
              <CalendarDays size={18} />
            </span>
            <div>
              <strong>Jamie’s on school pick-up</strong>
              <p>One less thing to coordinate. Today, 3:15pm.</p>
            </div>
          </div>
          <div className="notification-entry">
            <span className="notification-icon gold">
              <Sprout size={18} />
            </span>
            <div>
              <strong>{completedCount} little wins today</strong>
              <p>Ella and Leo are finding their rhythm.</p>
            </div>
          </div>
          {nudgeSaved && (
            <div className="notification-entry">
              <span className="notification-icon">
                <Bell size={18} />
              </span>
              <div>
                <strong>Leo’s kit reminder is pinned</strong>
                <p>You’ll find it in his routines.</p>
              </div>
            </div>
          )}
          <p className="notification-footnote">
            On this device · Sample family day
          </p>
        </div>
      )}

      {voiceOpen && (
        <VoiceAssistant
          onClose={() => setVoiceOpen(false)}
          onCommand={executeCommand}
          speechEnabled={speechEnabled}
        />
      )}
      {modal && (
        <Modal
          title={
            modal === "settings"
              ? "Make yourself at home"
              : modal === "event"
                ? "A new little plan"
                : modal === "task"
                  ? "A little job, all their own"
                  : "Pop it on the list"
          }
          onClose={() => setModal(null)}
        >
          {modal === "settings" ? (
            <div className="settings-content">
              <div className="settings-brand">
                <Sprout size={24} />
                <div>
                  <strong>Your home, a little calmer.</strong>
                  <p>kin · Working family dashboard demo</p>
                </div>
              </div>
              <label className="setting-toggle">
                <span>
                  <Volume2 size={19} />
                  <span>
                    <strong>Let kin speak back</strong>
                    <small>Hear the reply after a voice request.</small>
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={speechEnabled}
                  onChange={(e) => setSpeechEnabled(e.target.checked)}
                />
                <i />
              </label>
              <div className="settings-info">
                <h3>A quick word about this demo</h3>
                <p>
                  You’re exploring a sample family and Friday, 4 December 2026.
                  Your edits stay in this browser, including after a refresh.
                </p>
                <p>
                  The assistant understands everyday family requests locally.
                  Microphone dictation uses your browser’s speech service and
                  may need a secure connection and microphone permission.
                </p>
                <p>
                  Calendar sync, live weather, family accounts, background
                  notifications, and a cloud AI model are not connected. No
                  credentials are required to explore.
                </p>
              </div>
              <button
                className="button button-light"
                onClick={() => setModal(null)}
              >
                Lovely, let’s get going <ArrowRight size={15} />
              </button>
            </div>
          ) : (
            <form className="add-form" onSubmit={submitForm}>
              <label>
                {modal === "event"
                  ? "What’s the plan?"
                  : modal === "task"
                    ? "What needs doing?"
                    : "What do we need?"}
                <input
                  autoFocus
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={
                    modal === "event"
                      ? "e.g. A trip to the park"
                      : modal === "task"
                        ? "e.g. Pack your PE kit"
                        : "e.g. Strawberries"
                  }
                  required
                  maxLength={100}
                />
              </label>
              {modal !== "shopping" ? (
                <>
                  <label>
                    Who’s it for?
                    <select
                      value={formPerson}
                      onChange={(e) =>
                        setFormPerson(e.target.value as PersonId)
                      }
                    >
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="form-row">
                    {modal === "event" && (
                      <label>
                        Which day?
                        <input
                          type="date"
                          value={formDate}
                          onChange={(e) => setFormDate(e.target.value)}
                          required
                        />
                      </label>
                    )}
                    <label>
                      What time?
                      <input
                        type="time"
                        value={formTime}
                        onChange={(e) => setFormTime(e.target.value)}
                        required
                      />
                    </label>
                  </div>
                  {modal === "event" && (
                    <label>
                      Where? <span>(if you like)</span>
                      <input
                        value={formLocation}
                        onChange={(e) => setFormLocation(e.target.value)}
                        placeholder="e.g. Riverside park"
                      />
                    </label>
                  )}
                </>
              ) : (
                <>
                  <label>
                    How much? <span>(if you like)</span>
                    <input
                      value={formLocation}
                      onChange={(e) => setFormLocation(e.target.value)}
                      placeholder="e.g. 2 punnets"
                    />
                  </label>
                  <label>
                    Aisle
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                    >
                      {[
                        "Other",
                        "Fruit & veg",
                        "Dairy & eggs",
                        "Bakery",
                        "Cupboard",
                        "Household",
                      ].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <button
                type="button"
                className="form-voice-alternative"
                onClick={() => {
                  setModal(null);
                  setVoiceOpen(true);
                }}
              >
                <Mic size={16} /> Rather just say it? Talk to kin
              </button>
              <button
                className="button button-primary form-submit"
                type="submit"
              >
                <Plus size={17} />
                {modal === "shopping"
                  ? "Add to our list"
                  : modal === "task"
                    ? "Add to their routine"
                    : "Add to our calendar"}
              </button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input, button, select")?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const all = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input, select, [tabindex="0"]',
        );
        if (!all?.length) return;
        const first = all[0],
          last = all[all.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
