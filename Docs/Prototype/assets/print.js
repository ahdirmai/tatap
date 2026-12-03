(function () {
  const T = window.TATAP;
  const viewRoot = document.querySelector(".paper-wrap");
  const chips = Array.from(document.querySelectorAll("[data-print-template]"));
  const views = Array.from(document.querySelectorAll("[data-view]"));

  document.querySelectorAll("[data-qr]").forEach(function (el) {
    el.innerHTML = T.qrSvg(Number(el.dataset.qr) + 7, "QR verifikasi dokumen demo");
  });

  const pageStyle = document.createElement("style");
  document.head.appendChild(pageStyle);

  function show(name) {
    pageStyle.textContent = "@page { size: A4 " + (name === "exec" ? "landscape" : "portrait") + "; margin: 12mm; }";
    views.forEach(function (v) { v.hidden = v.dataset.view !== name; });
    chips.forEach(function (b) { b.classList.toggle("active", b.dataset.printTemplate === name); });
    try { history.replaceState(null, "", "#" + name); } catch (e) { /* file protocol */ }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  chips.forEach(function (b) {
    b.addEventListener("click", function () { show(b.dataset.printTemplate); });
  });

  const hash = (location.hash || "").replace("#", "");
  if (["report", "sp", "gatepass", "card", "exec"].indexOf(hash) > -1) show(hash);
  window.addEventListener("hashchange", function () {
    const h = (location.hash || "").replace("#", "");
    if (["report", "sp", "gatepass", "card", "exec"].indexOf(h) > -1) show(h);
  });

  document.getElementById("doPrint").addEventListener("click", function () {
    window.print();
  });
})();
