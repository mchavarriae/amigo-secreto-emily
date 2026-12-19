const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(value) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function secureRandomIndex(max) {
  if (!Number.isInteger(max) || max <= 0) throw new RangeError("max must be a positive integer");
  const ceiling = Math.floor(0x100000000 / max) * max;
  const values = new Uint32Array(1);
  do crypto.getRandomValues(values); while (values[0] >= ceiling);
  return values[0] % max;
}

function createAssignments(names) {
  if (!Array.isArray(names) || names.length < 2) throw new Error("At least two participants are required");
  const recipients = [...names];
  for (let i = recipients.length - 1; i > 0; i -= 1) {
    const j = secureRandomIndex(i);
    [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
  }
  return names.map((name, index) => ({ name, assignedTo: recipients[index] }));
}

async function encryptInvitation(payload) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify(payload));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  const combined = new Uint8Array(iv.length + ciphertext.length);
  combined.set(iv);
  combined.set(ciphertext, iv.length);
  return { cipher: toBase64Url(combined), key: toBase64Url(rawKey) };
}

async function decryptInvitation(cipher, encodedKey) {
  const combined = fromBase64Url(cipher);
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);
  const key = await crypto.subtle.importKey("raw", fromBase64Url(encodedKey), { name: "AES-GCM" }, false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(decoder.decode(plaintext));
}

function buildInviteUrl(baseUrl, encrypted) {
  const url = new URL(baseUrl);
  url.search = "";
  url.hash = `invite=${encrypted.cipher}&key=${encrypted.key}`;
  return url.toString();
}

function parseInviteHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const cipher = params.get("invite");
  const key = params.get("key");
  return cipher && key ? { cipher, key } : null;
}

const $ = (selector) => document.querySelector(selector);
const participants = [];
let generatedInvites = [];
let toastTimer;

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
}

function normalizeName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function renderParticipants() {
  const container = $("#participants");
  container.innerHTML = "";
  participants.forEach((name, index) => {
    const chip = document.createElement("span");
    chip.className = "participant-chip";
    chip.append(document.createTextNode(name));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", `Quitar a ${name}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      participants.splice(index, 1);
      renderParticipants();
    });
    chip.append(remove);
    container.append(chip);
  });
}

function addParticipant() {
  const input = $("#participant-name");
  const name = normalizeName(input.value);
  const error = $("#form-error");
  error.textContent = "";
  if (!name) return input.focus();
  if (participants.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    error.textContent = "Ese nombre ya está en la lista. Agrega una inicial o apellido para distinguirlo.";
    return;
  }
  participants.push(name);
  input.value = "";
  renderParticipants();
  input.focus();
}

function formatDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric" }).format(new Date(year, month - 1, day));
}

function inviteMessage(invite) {
  return `Hola, ${invite.name} ✨\n\nYa hicimos el Amigo Secreto de ${invite.event}. Abre tu enlace privado para descubrir a quién te tocó:\n\n${invite.url}\n\nNo reenvíes este enlace 🤫`;
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMessage);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    showToast(successMessage);
  }
}

function renderShareList() {
  const list = $("#share-list");
  list.innerHTML = "";
  generatedInvites.forEach((invite) => {
    const item = document.createElement("article");
    item.className = "share-item";

    const avatar = document.createElement("span");
    avatar.className = "share-avatar";
    avatar.textContent = invite.name.slice(0, 2).toUpperCase();

    const person = document.createElement("div");
    person.className = "share-person";
    const strong = document.createElement("strong");
    strong.textContent = invite.name;
    const small = document.createElement("small");
    small.textContent = "Enlace privado listo";
    person.append(strong, small);

    const buttons = document.createElement("div");
    buttons.className = "share-buttons";
    const copy = document.createElement("button");
    copy.className = "mini-button";
    copy.type = "button";
    copy.textContent = "Copiar";
    copy.addEventListener("click", () => copyText(invite.url, `Enlace de ${invite.name} copiado`));

    const whatsapp = document.createElement("a");
    whatsapp.className = "mini-button whatsapp";
    whatsapp.target = "_blank";
    whatsapp.rel = "noopener";
    whatsapp.href = `https://wa.me/?text=${encodeURIComponent(inviteMessage(invite))}`;
    whatsapp.textContent = "WhatsApp";
    buttons.append(copy, whatsapp);
    item.append(avatar, person, buttons);
    list.append(item);
  });
}

async function createDraw(event) {
  event.preventDefault();
  const error = $("#form-error");
  const eventName = normalizeName($("#event-name").value) || "Nuestro grupo";
  if (participants.length < 2) {
    error.textContent = "Agrega al menos 2 participantes para realizar el sorteo.";
    $("#participant-name").focus();
    return;
  }

  error.textContent = "";
  const button = $("#draw-button");
  button.disabled = true;
  button.querySelector("span").textContent = "Preparando enlaces…";

  try {
    const assignments = createAssignments(participants);
    const baseUrl = window.location.href.split("#")[0].split("?")[0];
    generatedInvites = await Promise.all(assignments.map(async ({ name, assignedTo }) => {
      const payload = {
        v: 1,
        event: eventName,
        name,
        assignedTo,
        date: $("#event-date").value,
        budget: normalizeName($("#budget").value),
        note: normalizeName($("#event-note").value),
      };
      const encrypted = await encryptInvitation(payload);
      return { name, event: eventName, url: buildInviteUrl(baseUrl, encrypted) };
    }));

    $("#summary-count").textContent = participants.length;
    $("#summary-event").textContent = eventName;
    renderShareList();
    $("#organizer-view").classList.add("hidden");
    $("#results-view").classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (drawError) {
    console.error(drawError);
    error.textContent = "No pudimos crear el sorteo. Prueba de nuevo en un navegador actualizado.";
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "Hacer el sorteo";
  }
}

function resetDraw() {
  generatedInvites = [];
  participants.splice(0);
  $("#raffle-form").reset();
  renderParticipants();
  $("#results-view").classList.add("hidden");
  $("#organizer-view").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function openRecipientView(invite) {
  $("#organizer-view").classList.add("hidden");
  $("#results-view").classList.add("hidden");
  $("#recipient-view").classList.remove("hidden");
  try {
    const data = await decryptInvitation(invite.cipher, invite.key);
    if (data.v !== 1 || !data.name || !data.assignedTo) throw new Error("Invalid invitation");
    $("#recipient-event").textContent = data.event || "AMIGO SECRETO";
    $("#recipient-name").textContent = data.name;
    $("#assigned-name").textContent = data.assignedTo;

    const details = $("#recipient-details");
    details.innerHTML = "";
    if (data.date) {
      const detail = document.createElement("div");
      detail.className = "detail";
      detail.innerHTML = `<small>Fecha</small><strong>${formatDate(data.date)}</strong>`;
      details.append(detail);
    }
    if (data.budget) {
      const detail = document.createElement("div");
      detail.className = "detail";
      const small = document.createElement("small");
      small.textContent = "Presupuesto";
      const strong = document.createElement("strong");
      strong.textContent = data.budget;
      detail.append(small, strong);
      details.append(detail);
    }
    if (data.note) {
      $("#recipient-note").textContent = `“${data.note}”`;
      $("#recipient-note").classList.remove("hidden");
    }
    $("#recipient-loading").classList.add("hidden");
    $("#recipient-content").classList.remove("hidden");
  } catch (error) {
    console.error(error);
    $("#recipient-loading").classList.add("hidden");
    $("#recipient-error").classList.remove("hidden");
  }
}

function setReveal(isRevealed) {
  $("#reveal-box").classList.toggle("is-revealed", isRevealed);
  $(".reveal-result").setAttribute("aria-hidden", String(!isRevealed));
  $("#reveal-button").textContent = isRevealed ? "Ocultar resultado" : "Revelar mi amiga secreta";
  $("#reveal-button").setAttribute("aria-pressed", String(isRevealed));
}

function initialize() {
  const reveal = $("#reveal-button");
  reveal.setAttribute("aria-pressed", "false");
  reveal.addEventListener("click", () => {
    setReveal(!$("#reveal-box").classList.contains("is-revealed"));
  });
  document.documentElement.dataset.appReady = "true";

  const invite = parseInviteHash(window.location.hash);
  if (invite) {
    openRecipientView(invite);
    return;
  }

  $("#add-participant").addEventListener("click", addParticipant);
  $("#participant-name").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addParticipant();
    }
  });
  $("#raffle-form").addEventListener("submit", createDraw);
  $("#new-draw").addEventListener("click", resetDraw);
  $("#copy-all").addEventListener("click", () => {
    const all = generatedInvites.map((invite) => `${invite.name}: ${invite.url}`).join("\n\n");
    copyText(all, "Todos los enlaces fueron copiados");
  });
}

initialize();
