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
    const redrawGrid = setupInteractiveGrid();

    function updateToggle() {
        themeToggle.setAttribute("aria-pressed", String(page.dataset.theme === "dark"));
    }

    updateToggle();

    themeToggle.addEventListener("click", () => {
        const nextTheme = page.dataset.theme === "dark" ? "light" : "dark";
        page.dataset.theme = nextTheme;
        updateToggle();
        redrawGrid();

        try {
            localStorage.setItem(themeStorageKey, nextTheme);
        } catch {
            // Theme switching still works when the preference cannot be saved.
        }
    });

    downloadButton.addEventListener("click", downloadContact);
});

function setupInteractiveGrid() {
    const canvas = document.getElementById("interactive-grid");
    const context = canvas.getContext("2d");

    if (!context) {
        return () => {};
    }

    const motion = window.matchMedia("(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)");
    const pointer = { x: 0, y: 0, active: false };
    let width = 0;
    let height = 0;
    let strength = 0;
    let frameId = null;

    function requestDraw() {
        if (motion.matches && frameId === null) {
            frameId = requestAnimationFrame(drawGrid);
        }
    }

    function resizeGrid() {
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
        requestDraw();
    }

    function drawGrid() {
        frameId = null;
        const targetStrength = pointer.active ? 1 : 0;
        strength += (targetStrength - strength) * 0.22;

        if (Math.abs(targetStrength - strength) < 0.01) {
            strength = targetStrength;
        }

        const styles = getComputedStyle(page);
        const cellSize = parseFloat(styles.getPropertyValue("--grid-size")) || 24;
        const radius = cellSize * 8;
        const maxMovement = cellSize * 1.5;

        context.clearRect(0, 0, width, height);
        context.beginPath();

        for (let y = 0; y < height; y += cellSize) {
            for (let x = 0; x < width; x += cellSize) {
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

        context.lineWidth = 1;
        context.strokeStyle = styles.getPropertyValue("--grid-color").trim();
        context.stroke();

        const themeAnimating = page.getAnimations().some(animation =>
            animation.transitionProperty === "--grid-color" && animation.playState === "running"
        );

        if (strength !== targetStrength || themeAnimating) {
            requestDraw();
        }
    }

    function resetPointer() {
        pointer.active = false;
        requestDraw();
    }

    function updateGridAvailability() {
        document.body.classList.toggle("interactive-grid-active", motion.matches);

        if (motion.matches) {
            resizeGrid();
        } else {
            pointer.active = false;
            strength = 0;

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
            requestDraw();
        }
    }, { passive: true });

    page.addEventListener("pointerleave", resetPointer);
    window.addEventListener("blur", resetPointer);
    window.addEventListener("resize", resizeGrid);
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
