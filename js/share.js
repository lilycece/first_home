// 공유하기. 브라우저 공유가 없으면 주소만 복사하고 짧게 알려 준다.
window.sharePlace = async function sharePlace({ title, text, url }) {
  const payload = { title, text, url };
  if (navigator.share) {
    try {
      await navigator.share(payload);
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  let copied = false;
  try {
    await navigator.clipboard.writeText(url);
    copied = true;
  } catch (err) {
    const area = document.createElement("textarea");
    area.value = url;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-999px";
    document.body.appendChild(area);
    area.select();
    copied = document.execCommand("copy");
    area.remove();
  }
  if (!copied) return;
  let toast = document.getElementById("siteToast");
  if (!toast) {
    toast = document.createElement("p");
    toast.id = "siteToast";
    toast.className = "site-toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }
  toast.textContent = "링크를 복사했어요";
  toast.hidden = false;
  clearTimeout(toast._hide);
  toast._hide = setTimeout(() => { toast.hidden = true; }, 2200);
};
