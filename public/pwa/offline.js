(() => {
  const key = "atlas:offline:resources";
  const status = document.getElementById("copy-status");
  const remove = document.getElementById("remove-copy");
  const list = document.getElementById("resources");
  const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const append = (parent, tag, text) => {
    if (typeof text !== "string" || !text.trim()) return null;
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  };
  const link = (parent, label, href) => {
    if (typeof href !== "string") return;
    try {
      const parsed = new URL(href);
      if (!["https:", "http:", "tel:"].includes(parsed.protocol)) return;
      const a = append(parent, "a", label);
      if (a) {
        a.href = parsed.href;
        if (parsed.protocol !== "tel:") {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
      }
    } catch {}
  };
  function render() {
    list.replaceChildren();
    remove.hidden = true;
    try {
      const stored = localStorage.getItem(key);
      if (!stored) {
        status.textContent = "No offline copy is stored on this device. While connected, open Saved and choose Keep an optional offline copy.";
        return;
      }
      const data = JSON.parse(stored);
      if (!Array.isArray(data?.resources) || Number.isNaN(Date.parse(data.exportedAt))) throw new Error("Invalid copy");
      const resources = data.resources.filter(r => r && typeof r.name === "string");
      status.textContent = "Saved " + new Date(data.exportedAt).toLocaleString() + " · " + resources.length + " resources";
      remove.hidden = false;
      for (const resource of resources) {
        const card = document.createElement("article");
        append(card, "h2", resource.name);
        append(card, "p", resource.address || [resource.city, resource.state].filter(Boolean).join(", ") || "See original source for location or joining information.");
        if (typeof resource.phone === "string") {
          const phone = resource.phone.replace(/[^+\d]/g, "");
          if (phone) link(card, resource.phone, "tel:" + phone);
        }
        append(card, "p", resource.description);
        if (resource.meeting) {
          const meeting = resource.meeting;
          const schedule = [
            Array.isArray(meeting.days) ? meeting.days.map(day => days[day]).filter(Boolean).join(", ") : "",
            meeting.time, meeting.timezone
          ].filter(Boolean).join(" · ");
          if (schedule) append(card, "p", "Saved schedule: " + schedule);
        }
        append(card, "p", resource.intake);
        if (resource.sourceCheckedAt) append(card, "p", "Source reviewed " + resource.sourceCheckedAt);
        if (typeof resource.sourceUrl === "string" && /^https?:\/\//i.test(resource.sourceUrl)) link(card, "Original source", resource.sourceUrl);
        list.append(card);
      }
    } catch {
      status.textContent = "The device copy could not be read. Reconnect to create a new copy, or remove this one.";
      remove.hidden = false;
    }
  }
  try {
    if (localStorage.getItem("atlas:view-mode") === "dark") document.documentElement.dataset.viewMode = "dark";
  } catch {}
  remove.addEventListener("click", () => {
    try { localStorage.removeItem(key); render(); }
    catch { status.textContent = "The copy could not be removed. Check your browser storage settings."; }
  });
  render();
})();

