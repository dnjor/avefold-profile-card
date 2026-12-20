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

    function updateToggle() {
        themeToggle.setAttribute("aria-pressed", String(page.dataset.theme === "dark"));
    }

    updateToggle();

    themeToggle.addEventListener("click", () => {
        const nextTheme = page.dataset.theme === "dark" ? "light" : "dark";
        page.dataset.theme = nextTheme;
        updateToggle();

        try {
            localStorage.setItem(themeStorageKey, nextTheme);
        } catch {
            // Theme switching still works when the preference cannot be saved.
        }
    });

    downloadButton.addEventListener("click", downloadContact);
});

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
