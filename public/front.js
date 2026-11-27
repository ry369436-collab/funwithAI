let state = {
  members: [
    { id: 0, name: "Roommate A", phone: "919000000001", count: 0, away: false },
    { id: 1, name: "Roommate B", phone: "919000000002", count: 0, away: false },
    { id: 2, name: "Roommate C", phone: "919000000003", count: 0, away: false },
    { id: 3, name: "Raju (Me)", phone: "919000000004", count: 0, away: false }
  ],
  currentIndex: 0,
  history: []
};

async function loadStateFromServer() {
  try {
    const response = await fetch("/api/state");
    if (!response.ok) throw new Error("Failed to fetch state");
    state = await response.json();
    render();
  } catch (err) {
    console.error(err);
    render();
  }
}

async function saveState() {
  render();
  try {
    const response = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state)
    });
    if (!response.ok) throw new Error("Failed to sync state");
    const saved = await response.json();
    state = saved;
    render();
  } catch (err) {
    console.error("MongoDB sync error:", err);
  }
}

function getNextActiveIndex(fromIndex) {
  const total = state.members.length;
  for (let step = 1; step <= total; step++) {
    const candidate = (fromIndex + step) % total;
    if (!state.members[candidate].away) {
      return candidate;
    }
  }
  return fromIndex;
}

function buildWhatsAppUrl(phone, text) {
  const cleanPhone = (phone || "").replace(/\D/g, "");
  const encodedText = encodeURIComponent(text);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

function processAndStampImage(file, personName) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 720;
        const scale = Math.min(1, MAX_WIDTH / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const now = new Date();
        const timestamp = now.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        });

        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        ctx.fillRect(0, canvas.height - 44, canvas.width, 44);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText(`💧 ${personName} • ${timestamp}`, 14, canvas.height - 16);

        resolve({
          dataUrl: canvas.toDataURL("image/jpeg", 0.72),
          timestamp
        });
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

document.getElementById("cameraInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const currentPerson = state.members[state.currentIndex];
  const { dataUrl, timestamp } = await processAndStampImage(file, currentPerson.name);

  currentPerson.count += 1;
  state.history.unshift({
    id: Date.now(),
    name: currentPerson.name,
    timestamp,
    image: dataUrl
  });

  if (state.history.length > 31) state.history.pop();

  const nextIndex = getNextActiveIndex(state.currentIndex);
  const nextPerson = state.members[nextIndex];
  state.currentIndex = nextIndex;

  await saveState();

  const message = `💧 Water Can Refilled!\n${currentPerson.name} just brought the Milton water can (${timestamp}).\n\n👉 @${nextPerson.name}, it's YOUR turn next!`;
  const waCard = document.getElementById("waAlertCard");
  const waLinkBtn = document.getElementById("waLinkBtn");

  document.getElementById("waTitle").textContent = `Logged by ${currentPerson.name}!`;
  document.getElementById("waSubtitle").textContent = `Next turn is ${nextPerson.name}. Tap below to send the WhatsApp alert.`;
  waLinkBtn.textContent = `📲 Alert ${nextPerson.name} on WhatsApp`;
  waLinkBtn.href = buildWhatsAppUrl(nextPerson.phone, message);
  waCard.classList.add("show");

  e.target.value = "";
});

document.getElementById("skipTurnBtn").addEventListener("click", async () => {
  const currentPerson = state.members[state.currentIndex];
  const nextIndex = getNextActiveIndex(state.currentIndex);
  const nextPerson = state.members[nextIndex];

  if (confirm(`Skip ${currentPerson.name}'s turn and pass it to ${nextPerson.name}?`)) {
    state.currentIndex = nextIndex;
    await saveState();
  }
});

document.getElementById("nudgeBtn").addEventListener("click", () => {
  const currentPerson = state.members[state.currentIndex];
  const msg = `💧 Hey ${currentPerson.name}, friendly reminder — it's your turn to bring the Milton water can!`;
  window.open(buildWhatsAppUrl(currentPerson.phone, msg), "_blank");
});

window.toggleAway = async function (index) {
  state.members[index].away = !state.members[index].away;
  if (index === state.currentIndex && state.members[index].away) {
    state.currentIndex = getNextActiveIndex(index);
  }
  await saveState();
};

function render() {
  const currentPerson = state.members[state.currentIndex];
  const nextIndex = getNextActiveIndex(state.currentIndex);
  const nextPerson = state.members[nextIndex];

  document.getElementById("currentPersonName").textContent = currentPerson.name;
  document.getElementById("nextPersonText").textContent = `Next up: ${nextPerson.name}`;

  const totalCans = state.members.reduce((sum, m) => sum + m.count, 0);
  document.getElementById("totalCansBadge").textContent = `${totalCans} Can${totalCans === 1 ? "" : "s"}`;

  const queueList = document.getElementById("queueList");
  queueList.innerHTML = "";
  state.members.forEach((member, idx) => {
    const isCurrent = idx === state.currentIndex;
    const row = document.createElement("div");
    row.className = `member-row ${isCurrent ? "active" : ""} ${member.away ? "away" : ""}`;
    row.innerHTML = `
      <div class="member-info">
        <div class="avatar">${member.name.charAt(0).toUpperCase()}</div>
        <div>
          <div class="member-name">${member.name} ${isCurrent ? "• Turn" : ""}</div>
          <div class="member-meta">${member.count} cans brought ${member.away ? "• Away" : ""}</div>
        </div>
      </div>
      <button class="away-toggle ${member.away ? "is-away" : ""}" onclick="toggleAway(${idx})">
        ${member.away ? "Back" : "Away"}
      </button>
    `;
    queueList.appendChild(row);
  });

  const historyList = document.getElementById("historyList");
  if (state.history.length === 0) {
    historyList.innerHTML = `<div class="empty-state">No photos yet. Tap <strong>Capture Live Milton Photo</strong> when water arrives!</div>`;
  } else {
    historyList.innerHTML = state.history
      .map(
        (item) => `
        <div class="history-item">
          <img class="history-img" src="${item.image}" alt="Water can proof by ${item.name}" loading="lazy" />
          <div class="history-caption">
            <strong>${item.name}</strong>
            <span class="history-time">${item.timestamp}</span>
          </div>
        </div>
      `
      )
      .join("");
  }
}

const modal = document.getElementById("settingsModal");
document.getElementById("openSettingsBtn").addEventListener("click", () => {
  const container = document.getElementById("settingsInputs");
  container.innerHTML = state.members
    .map(
      (m, idx) => `
      <div class="member-edit-group">
        <input type="text" id="name_${idx}" value="${m.name}" placeholder="Name" />
        <input type="tel" id="phone_${idx}" value="${m.phone}" placeholder="9198XXXXXXXX" />
      </div>
    `
    )
    .join("");
  modal.classList.add("open");
});

document.getElementById("closeSettingsBtn").addEventListener("click", () => {
  modal.classList.remove("open");
});

document.getElementById("saveSettingsBtn").addEventListener("click", async () => {
  state.members.forEach((m, idx) => {
    const newName = document.getElementById(`name_${idx}`).value.trim();
    const newPhone = document.getElementById(`phone_${idx}`).value.trim();
    if (newName) m.name = newName;
    m.phone = newPhone;
  });
  modal.classList.remove("open");
  await saveState();
});

document.getElementById("clearHistoryBtn").addEventListener("click", async () => {
  if (confirm("Clear all saved proof photos?")) {
    state.history = [];
    await saveState();
  }
});

loadStateFromServer();