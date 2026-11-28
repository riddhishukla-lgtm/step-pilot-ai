// mock-portal/mock-portal.js
// Renders a fixed set of fake exercises and exposes a small DOM API
// (data-exercise attributes + CustomEvents) that content/mock-portal-content.js
// drives. Plain classic script — no bundler, no dependencies.

const EXERCISES = [
  { number: 1, kind: "Fill in the blank", prompt: "She ___ (go) to school every day." },
  { number: 2, kind: "Multiple choice", prompt: "Choose the correct article: I saw ___ elephant." },
  { number: 3, kind: "Short answer", prompt: "Describe your weekend in two sentences." },
  { number: 4, kind: "Fill in the blank", prompt: "They have ___ (live) here since 2010." },
  { number: 5, kind: "Vocabulary", prompt: "Give a synonym for 'happy'." },
  { number: 6, kind: "Multiple choice", prompt: "Which sentence is grammatically correct?" },
  { number: 7, kind: "Short answer", prompt: "Explain the difference between 'affect' and 'effect'." },
  { number: 8, kind: "Fill in the blank", prompt: "By next year, she ___ (finish) her degree." },
  { number: 9, kind: "Listening (mock)", prompt: "Summarize the audio clip you just heard." },
  { number: 10, kind: "Short answer", prompt: "Write a polite email requesting a deadline extension." }
];

function renderExercises() {
  const list = document.getElementById("exercise-list");
  list.innerHTML = "";

  for (const exercise of EXERCISES) {
    const card = document.createElement("section");
    card.className = "exercise-card";
    card.dataset.exerciseNumber = String(exercise.number);
    card.id = `exercise-${exercise.number}`;

    const isTextarea = exercise.kind === "Short answer" || exercise.kind === "Listening (mock)";
    const inputHtml = isTextarea
      ? `<textarea rows="2" placeholder="Your answer..."></textarea>`
      : `<input type="text" placeholder="Your answer..." />`;

    card.innerHTML = `
      <div class="exercise-title">
        <h2>Exercise ${exercise.number}</h2>
        <span class="exercise-kind">${exercise.kind}</span>
      </div>
      <p class="exercise-prompt">${exercise.prompt}</p>
      ${inputHtml}
      <div class="exercise-status">Not started</div>
    `;
    list.appendChild(card);
  }
}

function setActiveExercise(number) {
  document.querySelectorAll(".exercise-card").forEach((card) => {
    const cardNumber = Number(card.dataset.exerciseNumber);
    card.classList.remove("active");
    if (cardNumber < number) {
      card.classList.add("completed");
      card.querySelector(".exercise-status").textContent = "Reviewed";
    } else if (cardNumber === number) {
      card.classList.add("active");
      card.querySelector(".exercise-status").textContent = "In progress...";
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
}

renderExercises();

// Expose a tiny API for the content script (same page context) and report
// the exercise count up via a CustomEvent so it can forward it to the
// background service worker.
window.__stepPilotMockPortal = {
  exerciseCount: EXERCISES.length,
  setActiveExercise
};

// The content script runs in an isolated JS world: it shares the DOM but
// not plain object properties, so cross-world calls go through CustomEvents
// on `window` rather than through window.__stepPilotMockPortal directly.
window.addEventListener("step-pilot-load-exercise", (event) => {
  setActiveExercise(event.detail.exerciseNumber);
});

window.dispatchEvent(
  new CustomEvent("step-pilot-mock-portal-ready", {
    detail: { exerciseCount: EXERCISES.length }
  })
);
