"use strict";

const battleAudio = createBattleAudio(document.querySelector("#mute"));
const arena = createArena(document.querySelector("#arena"), battleAudio);
const mainMenu = document.querySelector("#commands");
const skillsMenu = document.querySelector("#skills");
const skillsButton = mainMenu.querySelector('[data-action="skills"]');
const skillButtons = [...skillsMenu.querySelectorAll("[data-owner]")];
const ultimateTitle = document.querySelector("#ultimate-title");
const ultimateName = ultimateTitle.querySelector("strong");
const restart = document.querySelector("#restart");
const testKo = document.querySelector("#test-ko");
const turn = document.querySelector("#turn");
const turnItems = [...document.querySelectorAll(".turn-order [data-fighter]")];
const intent = document.querySelector("#intent");
const message = document.querySelector("#message");
const dummyHp = document.querySelector("#dummy-hp");
const dummyHealth = document.querySelector("#dummy-health");
const party = {
  ichigo: {
    name: "Ichigo", damage: 17,
    hp: document.querySelector("#ichigo-hp"),
    health: document.querySelector("#ichigo-health"),
    meter: document.querySelector("#energy"),
    energy: document.querySelector("#energy-value"),
  },
  asta: {
    name: "Asta", damage: 19,
    hp: document.querySelector("#asta-hp"),
    health: document.querySelector("#asta-health"),
    meter: document.querySelector("#asta-energy"),
    energy: document.querySelector("#asta-energy-value"),
  },
};
const partyOrder = Object.keys(party);
const skills = {
  getsuga: { owner: "ichigo", name: "Getsuga Tenshō", damage: 42, cost: 2 },
  ultimate: { owner: "ichigo", name: "Getsuga Jujisho", damage: 78, cost: 3, ultimate: true },
  "bull-thrush": { owner: "asta", name: "Bull Thrush", damage: 45, cost: 2 },
  "black-meteorite": { owner: "asta", name: "Black Meteorite", damage: 78, cost: 3, ultimate: true },
};

let state;
let menu;
let battleRun = 0;

function render() {
  const { actor, allies, phase, target } = state;
  for (const [id, member] of Object.entries(party)) {
    const { hp, energy } = allies[id];
    member.hp.value = hp;
    member.health.textContent = hp ? `${hp} / ${member.hp.max}` : "KO";
    member.meter.value = energy;
    member.energy.textContent = `${energy} / ${member.meter.max}`;
    document.querySelector(`#${id}-card`).dataset.active = String(actor === id);
    arena.setKnockedOut(id, hp === 0);
  }
  dummyHp.value = state.dummyHp;
  dummyHealth.textContent = `${state.dummyHp} / ${dummyHp.max}`;
  arena.setWoundUp(Boolean(actor && target));
  const name = party[actor]?.name ?? "Dummy";
  turn.textContent = actor ? `${name}’s turn` : phase === "victory" ? "Victory" : "Defeat";
  intent.textContent = !actor ? "Battle complete" : target ? `Next: Swing at ${party[target].name}` : "Next: Wind up";

  for (const item of turnItems) {
    const id = item.dataset.fighter;
    item.dataset.ko = String((allies[id]?.hp ?? state.dummyHp) === 0);
    if (actor === id) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  }
  if (party[actor]) {
    skillsMenu.dataset.owner = actor;
    skillsMenu.setAttribute("aria-label", `${name}’s skills`);
    for (const button of skillButtons) {
      button.hidden = button.dataset.owner !== actor;
      button.setAttribute("aria-disabled", String(allies[actor].energy < skills[button.dataset.action].cost));
    }
  }
  mainMenu.hidden = phase !== "player" || menu !== mainMenu;
  skillsMenu.hidden = phase !== "player" || menu !== skillsMenu;
  skillsButton.setAttribute("aria-expanded", String(!skillsMenu.hidden));
  restart.disabled = phase === "action" || phase === "enemy";
  testKo.disabled = !actor;
}

function showMenu(nextMenu, target = nextMenu.querySelector("button:not([hidden])")) {
  menu = nextMenu;
  render();
  const focus = target.hidden ? nextMenu.querySelector("button:not([hidden])") : target;
  focus.focus({ preventScroll: true });
}

function reset() {
  battleRun++;
  battleAudio.stop();
  state = {
    allies: Object.fromEntries(partyOrder.map((id) => [id, { hp: party[id].hp.max, energy: 0, guarding: false }])),
    dummyHp: dummyHp.max, actor: partyOrder[0], phase: "player", target: null, targetIndex: 0,
  };
  arena.setOutcome("");
  message.textContent = "Choose Ichigo’s action.";
  showMenu(mainMenu);
}

function finish(outcome, summary) {
  state.phase = outcome;
  state.actor = null;
  arena.setOutcome(outcome);
  message.textContent = summary;
  render();
  restart.focus({ preventScroll: true });
}

function startPlayerTurn(id, summary) {
  state.phase = "player";
  state.actor = id;
  message.textContent = summary;
  showMenu(mainMenu);
}

async function enemyTurn(result) {
  const run = battleRun;
  state.phase = "enemy";
  state.actor = "dummy";
  render();
  turn.focus({ preventScroll: true });
  if (state.target) {
    const id = state.target;
    const target = state.allies[id];
    const name = party[id].name;
    const damage = Math.min(target.guarding ? 6 : 24, target.hp);
    message.textContent = `${result} The dummy swings at ${name}.`;
    await arena.play(target.guarding ? "block" : "swing", id, () => {
      target.hp -= damage;
      render();
    });
    if (run !== battleRun) return;
    result = target.hp === 0 ? `${name} was knocked out.`
      : target.guarding ? `${name} guarded and took ${damage} damage.`
        : `${name} took ${damage} damage.`;
    state.target = null;
  } else {
    await arena.play("windup");
    if (run !== battleRun) return;
    const living = [...partyOrder.slice(state.targetIndex), ...partyOrder.slice(0, state.targetIndex)];
    state.target = living.find((id) => state.allies[id].hp > 0);
    state.targetIndex = (partyOrder.indexOf(state.target) + 1) % partyOrder.length;
    result = `${result} The dummy winds up against ${party[state.target].name}.`;
  }

  for (const ally of Object.values(state.allies)) ally.guarding = false;
  const next = partyOrder.find((id) => state.allies[id].hp > 0);
  if (next) startPlayerTurn(next, result);
  else finish("defeat", `${result} Your party was defeated.`);
}

async function choose(action) {
  if (state.phase !== "player") return;
  const run = battleRun;
  const id = state.actor;
  const member = party[id];
  const ally = state.allies[id];
  const skill = skills[action];
  if (skill && (skill.owner !== id || ally.energy < skill.cost)) return;

  state.phase = "action";
  render();
  turn.focus({ preventScroll: true });
  let result;
  if (action === "guard") {
    ally.guarding = true;
    message.textContent = `${member.name} braces for the dummy’s next move.`;
    await arena.play("guard", id);
    if (run !== battleRun) return;
    result = `${member.name} guarded.`;
  } else {
    const name = skill?.name ?? "Attack";
    const damage = Math.min(skill?.damage ?? member.damage, state.dummyHp);
    if (skill?.ultimate) ultimateName.textContent = name;
    ultimateTitle.hidden = !skill?.ultimate;
    message.textContent = `${member.name} uses ${name}.`;
    await arena.play(action, id, () => {
      state.dummyHp -= damage;
      ally.energy = skill ? ally.energy - skill.cost : Math.min(member.meter.max, ally.energy + 1);
      render();
    });
    if (run !== battleRun) return;
    ultimateTitle.hidden = true;
    result = `${member.name} dealt ${damage} damage.`;
  }

  if (state.dummyHp === 0) {
    finish("victory", `${result} Your party defeated the training dummy.`);
    return;
  }
  const next = partyOrder.slice(partyOrder.indexOf(id) + 1).find((name) => state.allies[name].hp > 0);
  if (next) startPlayerTurn(next, result);
  else await enemyTurn(result);
}

restart.addEventListener("click", reset);
testKo.addEventListener("click", () => {
  battleRun++;
  arena.cancel();
  battleAudio.stop();
  ultimateTitle.hidden = true;
  for (const ally of Object.values(state.allies)) ally.hp = 0;
  finish("defeat", "Your party was knocked out.");
});
for (const button of document.querySelectorAll("[data-action]")) {
  button.addEventListener("click", () => {
    if (state.phase !== "player" || !menu.contains(button) || button.getAttribute("aria-disabled") === "true") return;
    const action = button.dataset.action;
    if (action === "skills") showMenu(skillsMenu);
    else if (action === "back") showMenu(mainMenu, skillsButton);
    else void choose(action);
  });
}
document.addEventListener("keydown", (event) => {
  if (state.phase !== "player" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  if (event.key === "Escape" && menu === skillsMenu) {
    event.preventDefault();
    showMenu(mainMenu, skillsButton);
    return;
  }

  const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (direction) {
    event.preventDefault();
    const buttons = [...menu.querySelectorAll("button:not([hidden])")];
    const current = buttons.indexOf(document.activeElement);
    const index = current < 0 ? 0 : (current + direction + buttons.length) % buttons.length;
    buttons[index].focus({ preventScroll: true });
  } else if (event.repeat && (event.key === "Enter" || event.key === " ") && menu.contains(event.target)) {
    event.preventDefault();
  }
});
reset();
