const themeStorageKey = "avefold-theme";
const page = document.documentElement;

// Restore the saved theme before the stylesheet and page are rendered.
try {
    const savedTheme = localStorage.getItem(themeStorageKey);

    if (savedTheme === "light" || savedTheme === "dark") {
        page.dataset.theme = savedTheme;
    }
} catch {
    // Keep the default theme if browser storage is unavailable.
}

document.addEventListener("DOMContentLoaded", () => {
    const themeToggle = document.getElementById("theme-toggle");
    const downloadButton = document.getElementById("download-contact");
    const redrawAnimations = setupInteractiveAnimations();

    function updateToggle() {
        themeToggle.setAttribute("aria-pressed", String(page.dataset.theme === "dark"));
    }

    updateToggle();

    themeToggle.addEventListener("click", () => {
        const nextTheme = page.dataset.theme === "dark" ? "light" : "dark";
        page.dataset.theme = nextTheme;
        updateToggle();
        redrawAnimations();

        try {
            localStorage.setItem(themeStorageKey, nextTheme);
        } catch {
            // Theme switching still works when the preference cannot be saved.
        }
    });

    downloadButton.addEventListener("click", downloadContact);

    for (const control of document.querySelectorAll(".theme-toggle, .social-link, .download-contact")) {
        control.addEventListener("pointerdown", event => {
            if (event.pointerType === "touch" || event.pointerType === "pen") {
                control.classList.add("touch-pressed");
            }
        }, { passive: true });

        for (const eventName of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"]) {
            control.addEventListener(eventName, () => control.classList.remove("touch-pressed"));
        }
    }
});

function setupInteractiveAnimations() {
    const canvas = document.getElementById("interactive-grid");
    const context = canvas.getContext("2d");

    if (!context) {
        return () => {};
    }

    const motion = window.matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
    const glow = document.getElementById("cursor-glow");
    const pointer = { x: 0, y: 0, active: false };
    let width = 0;
    let height = 0;
    let cellSize = 24;
    let restingGrid;
    let gridDirty = true;
    let gridColor = "";
    let strength = 0;
    let frameId = null;
    let previousTime = null;

    function requestDraw() {
        if (motion.matches && frameId === null) {
            frameId = requestAnimationFrame(animate);
        }
    }

    function resizeAnimations() {
        if (!motion.matches) {
            return;
        }

        const bounds = canvas.getBoundingClientRect();
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        width = bounds.width;
        height = bounds.height;
        canvas.width = Math.round(width * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        cellSize = parseFloat(getComputedStyle(page).getPropertyValue("--grid-size")) || 24;
        restingGrid = new Path2D();

        // Cache straight grid lines and reuse them between frames.
        for (let x = 0; x < width; x += cellSize) {
            restingGrid.moveTo(x + 0.5, 0);
            restingGrid.lineTo(x + 0.5, height);
        }

        for (let y = 0; y < height; y += cellSize) {
            restingGrid.moveTo(0, y + 0.5);
            restingGrid.lineTo(width, y + 0.5);
        }

        gridDirty = true;
        requestDraw();
    }

    function drawGrid() {
        const radius = cellSize * 8;
        const maxMovement = cellSize * 1.5;
        context.clearRect(0, 0, width, height);
        context.lineWidth = 1;
        context.strokeStyle = gridColor;

        if (strength === 0) {
            context.stroke(restingGrid);
            return;
        }

        // Only calculate individual squares near the pointer. The rest of the
        // viewport uses the cached straight lines.
        const padding = radius + cellSize;
        const leftEdge = Math.max(0, Math.floor((pointer.x - padding) / cellSize) * cellSize);
        const topEdge = Math.max(0, Math.floor((pointer.y - padding) / cellSize) * cellSize);
        const rightEdge = Math.min(Math.ceil(width / cellSize) * cellSize,
            Math.ceil((pointer.x + padding) / cellSize) * cellSize);
        const bottomEdge = Math.min(Math.ceil(height / cellSize) * cellSize,
            Math.ceil((pointer.y + padding) / cellSize) * cellSize);

        if (leftEdge >= rightEdge || topEdge >= bottomEdge) {
            context.stroke(restingGrid);
            return;
        }

        context.save();
        context.beginPath();
        context.rect(0, 0, width, height);
        context.rect(leftEdge, topEdge, rightEdge - leftEdge, bottomEdge - topEdge);
        context.clip("evenodd");
        context.stroke(restingGrid);
        context.restore();
        context.beginPath();

        for (let y = topEdge; y < bottomEdge; y += cellSize) {
            for (let x = leftEdge; x < rightEdge; x += cellSize) {
                const centerX = x + cellSize / 2;
                const centerY = y + cellSize / 2;
                const dx = centerX - pointer.x;
                const dy = centerY - pointer.y;
                const distance = Math.hypot(dx, dy);
                const proximity = Math.max(0, 1 - distance / radius);
                const influence = strength * proximity ** 2;

                if (influence === 0) {
                    // Draw each resting grid edge once to keep its original opacity.
                    context.moveTo(x + 0.5, y + cellSize + 0.5);
                    context.lineTo(x + 0.5, y + 0.5);
                    context.lineTo(x + cellSize + 0.5, y + 0.5);
                    continue;
                }

                // Nearby cells shrink and move away from the mouse.
                const size = cellSize * (1 - 0.65 * influence);
                const movement = maxMovement * influence / Math.max(distance, cellSize / 2);
                const left = centerX + dx * movement - size / 2;
                const top = centerY + dy * movement - size / 2;

                context.rect(left + 0.5, top + 0.5, size, size);
            }
        }

        context.stroke();
    }

    function animate(time) {
        frameId = null;
        const elapsed = previousTime === null ? 16.67 : Math.min(time - previousTime, 50);
        previousTime = time;
        const easing = 1 - Math.exp(-elapsed / 70);

        const targetStrength = pointer.active ? 1 : 0;
        const previousStrength = strength;
        strength += (targetStrength - strength) * easing;

        if (Math.abs(targetStrength - strength) < 0.01) {
            strength = targetStrength;
        }

        const color = getComputedStyle(page).getPropertyValue("--grid-color").trim();
        if (gridDirty || previousStrength !== strength || gridColor !== color) {
            gridColor = color;
            drawGrid();
        }

        if (gridDirty || previousStrength !== strength) {
            glow.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0) translate(-50%, -50%)`;
            glow.style.opacity = String(strength * 0.65);
        }

        gridDirty = false;

        const themeAnimating = page.getAnimations().some(animation =>
            animation.transitionProperty === "--grid-color" && animation.playState === "running"
        );

        if (strength !== targetStrength || themeAnimating) {
            requestDraw();
        } else {
            previousTime = null;
        }
    }

    function resetPointer() {
        if (pointer.active) {
            pointer.active = false;
            requestDraw();
        }
    }

    function updateGridAvailability() {
        document.body.classList.toggle("interactive-grid-active", motion.matches);

        if (motion.matches) {
            resizeAnimations();
        } else {
            pointer.active = false;
            strength = 0;
            previousTime = null;
            glow.style.opacity = "0";

            if (frameId !== null) {
                cancelAnimationFrame(frameId);
                frameId = null;
            }
        }
    }

    window.addEventListener("pointermove", event => {
        if (motion.matches && event.pointerType === "mouse") {
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            pointer.active = true;
            gridDirty = true;
            requestDraw();
        }
    }, { passive: true });

    // A touch or pen interaction on a hybrid device clears the mouse effect.
    window.addEventListener("pointerdown", event => {
        if (event.pointerType !== "mouse") {
            resetPointer();
        }
    }, { passive: true });

    window.addEventListener("pointercancel", resetPointer);
    page.addEventListener("pointerleave", resetPointer);
    window.addEventListener("blur", resetPointer);
    window.addEventListener("resize", resizeAnimations);
    motion.addEventListener("change", updateGridAvailability);

    updateGridAvailability();
    return requestDraw;
}

function escapeVCardText(value) {
    return value
        .replace(/\\/g, "\\\\")
        .replace(/\r\n|\r|\n/g, "\\n")
        .replace(/;/g, "\\;")
        .replace(/,/g, "\\,");
}

function downloadContact() {
    const fullName = document.getElementById("profile-name").textContent.trim();
    const role = document.querySelector(".profile-role").textContent.trim();
    const bio = document.querySelector(".profile-bio").textContent.trim();
    const socialUrls = Array.from(document.querySelectorAll(".social-link"), link => link.href);

    const nameParts = fullName.split(/\s+/);
    const familyName = nameParts.length > 1 ? nameParts.pop() : "";
    const givenName = nameParts.join(" ");

    const vCard = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${escapeVCardText(familyName)};${escapeVCardText(givenName)};;;`,
        `FN:${escapeVCardText(fullName)}`,
        `TITLE:${escapeVCardText(role)}`,
        `NOTE:${escapeVCardText(bio)}`,
        ...socialUrls.map(url => `URL:${url}`),
        "END:VCARD",
        ""
    ].join("\r\n");

    const fileName = fullName.toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "");
    const contactFile = new Blob([vCard], { type: "text/vcard;charset=utf-8" });
    const downloadUrl = URL.createObjectURL(contactFile);
    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = `${fileName || "contact"}.vcf`;
    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}
