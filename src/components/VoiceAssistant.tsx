import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  CalendarDays,
  Check,
  CircleHelp,
  Mic,
  MicOff,
  ShoppingBag,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import "./voice.css";

type VoiceStatus = "idle" | "listening" | "thinking" | "done";
type RecognitionAlternative = { transcript: string };
type RecognitionResult = {
  isFinal: boolean;
  [index: number]: RecognitionAlternative;
};
type RecognitionEvent = {
  resultIndex: number;
  results: { length: number; [index: number]: RecognitionResult };
};
type RecognitionError = { error: string };
type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionError) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionConstructor = new () => BrowserRecognition;
type SpeechWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};

type Props = {
  onClose: () => void;
  onCommand: (text: string) => string;
  speechEnabled: boolean;
};

const suggestions = [
  {
    label: "What’s happening today?",
    command: "What’s happening today?",
    icon: CalendarDays,
  },
  {
    label: "Add bananas and milk",
    command: "Add bananas and milk to shopping",
    icon: ShoppingBag,
  },
  {
    label: "Remind Leo about his PE kit",
    command: "Remind Leo to pack his PE kit at 8 am",
    icon: Check,
  },
  {
    label: "Leave a note for everyone",
    command: "Leave a note: Pizza and a film on Saturday?",
    icon: StickyNote,
  },
];

export default function VoiceAssistant({
  onClose,
  onCommand,
  speechEnabled,
}: Props) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const micRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const propsRef = useRef({ onClose, onCommand, speechEnabled });
  propsRef.current = { onClose, onCommand, speechEnabled };
  const recognitionConstructor =
    (window as SpeechWindow).SpeechRecognition ||
    (window as SpeechWindow).webkitSpeechRecognition;
  const supported = Boolean(recognitionConstructor);

  useEffect(() => {
    if (!speechEnabled) window.speechSynthesis?.cancel();
  }, [speechEnabled]);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (supported) micRef.current?.focus();
    else inputRef.current?.focus();

    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === "Escape") propsRef.current.onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), [tabindex="0"]',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeys);
    return () => {
      document.removeEventListener("keydown", handleKeys);
      recognitionRef.current?.abort();
      if (timerRef.current) clearTimeout(timerRef.current);
      window.speechSynthesis?.cancel();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
    // Keep the dialog and its focus lifecycle stable while parent data changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function runCommand(raw: string) {
    const text = raw.trim();
    if (!text || status === "thinking") return;
    recognitionRef.current?.abort();
    setError("");
    setSubmitted(text);
    setMessage("");
    setReply("");
    setStatus("thinking");
    timerRef.current = setTimeout(() => {
      try {
        const result = propsRef.current.onCommand(text);
        setReply(result);
        setStatus("done");
        if (propsRef.current.speechEnabled && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(result);
          utterance.lang = "en-GB";
          utterance.rate = 0.96;
          window.speechSynthesis.speak(utterance);
        }
      } catch {
        setStatus("idle");
        setError(
          "That didn’t quite work. Try a shorter request, or tap an example below.",
        );
      }
    }, 220);
  }

  function toggleListening() {
    if (status === "listening") {
      recognitionRef.current?.stop();
      setStatus("idle");
      return;
    }
    if (!recognitionConstructor) return;
    window.speechSynthesis?.cancel();
    setError("");
    setMessage("");
    setReply("");
    setSubmitted("");
    const recognition = new recognitionConstructor();
    recognition.lang = "en-GB";
    recognition.continuous = false;
    recognition.interimResults = true;
    let handled = false;
    recognition.onresult = (event) => {
      let transcript = "";
      let final = false;
      for (
        let index = event.resultIndex;
        index < event.results.length;
        index += 1
      ) {
        transcript += event.results[index][0].transcript;
        final ||= event.results[index].isFinal;
      }
      setMessage(transcript);
      if (final && !handled) {
        handled = true;
        runCommand(transcript);
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "aborted") return;
      setStatus("idle");
      const errors: Record<string, string> = {
        "not-allowed":
          "Microphone access is off. Allow it in your browser’s site settings, then try again.",
        "service-not-allowed":
          "Your browser’s speech service is unavailable here. You can still tap an example or send a message.",
        "audio-capture":
          "I couldn’t find a microphone. Check that one is connected and available.",
        "no-speech":
          "I didn’t catch anything that time. Tap the microphone and try again.",
        network:
          "Your browser’s speech service needs a connection. Try again, or tap an example below.",
      };
      setError(
        errors[event.error] ||
          "Voice recognition is unavailable right now. Try an example or send a message below.",
      );
    };
    recognition.onend = () =>
      setStatus((current) => (current === "listening" ? "idle" : current));
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setStatus("listening");
    } catch {
      setError("The microphone couldn’t start. Please try again.");
      setStatus("idle");
    }
  }

  return (
    <div
      className="voice-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="voice-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Talk to kin"
        aria-describedby="voice-description"
        ref={dialogRef}
      >
        <div className="voice-topline">
          <span>
            <Sparkles size={15} /> A LITTLE LESS ON YOUR MIND
          </span>
          <button
            className="voice-close"
            onClick={onClose}
            aria-label="Close voice assistant"
          >
            <X size={20} />
          </button>
        </div>
        <h2>Just say the word.</h2>
        <p id="voice-description" className="voice-description">
          Plans, little reminders, the last of the milk.
          <br />
          Let’s take something off your plate.
        </p>
        <div className={`voice-mic-area voice-state-${status}`}>
          <div className="voice-mic-ring voice-ring-outer" />
          <div className="voice-mic-ring voice-ring-inner" />
          <button
            ref={micRef}
            className="voice-microphone"
            disabled={!supported || status === "thinking"}
            aria-label={
              status === "listening" ? "Stop listening" : "Start listening"
            }
            onClick={toggleListening}
          >
            {supported ? (
              <Mic size={31} strokeWidth={1.6} />
            ) : (
              <MicOff size={31} strokeWidth={1.6} />
            )}
          </button>
        </div>
        <div className="voice-status" role="status" aria-live="polite">
          <strong>
            {status === "listening"
              ? "I’m listening…"
              : status === "thinking"
                ? "One little moment…"
                : status === "done"
                  ? "One less thing to think about."
                  : supported
                    ? "Tap the microphone to begin"
                    : "Try a message or an example below"}
          </strong>
          <span>
            {status === "listening"
              ? "Speak naturally. I’ll take it from here."
              : !supported
                ? "This browser doesn’t support voice recognition."
                : "A little help, whenever you need it."}
          </span>
        </div>
        {error && (
          <p className="voice-error" role="alert">
            <CircleHelp size={17} />
            {error}
          </p>
        )}
        {submitted && (
          <div
            className="voice-conversation"
            aria-live="polite"
            aria-atomic="true"
          >
            <p className="voice-request">“{submitted}”</p>
            {reply && (
              <p className="voice-reply">
                <Sparkles size={18} />
                <span>{reply}</span>
              </p>
            )}
          </div>
        )}
        {!submitted && (
          <div className="voice-examples">
            <span className="voice-small-label">A FEW THINGS YOU CAN SAY</span>
            {suggestions.map(({ label, command, icon: Icon }) => (
              <button
                key={command}
                onClick={() => runCommand(command)}
                disabled={status === "thinking"}
              >
                <Icon size={17} />
                <span>“{label}”</span>
                <ArrowUp size={15} />
              </button>
            ))}
          </div>
        )}
        <form
          className="voice-message-form"
          onSubmit={(event) => {
            event.preventDefault();
            runCommand(message);
          }}
        >
          <input
            ref={inputRef}
            aria-label="Message kin"
            placeholder="Or type a little something…"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            disabled={status === "thinking"}
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={!message.trim() || status === "thinking"}
          >
            <ArrowUp size={20} />
          </button>
        </form>
        <p className="voice-privacy">
          Local demo assistant · Voice recognition uses your browser’s speech
          service
        </p>
      </div>
    </div>
  );
}
