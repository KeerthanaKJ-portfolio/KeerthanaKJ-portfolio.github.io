document.addEventListener("DOMContentLoaded", () => {
    // Mark the current page in the menu (it gets the orange underline)
    const pageName = path => path.split("/").pop().replace(/\.html$/, "") || "index";
    document.querySelectorAll(".menu a").forEach(link => {
        if (pageName(link.pathname) === pageName(window.location.pathname)) {
            link.setAttribute("aria-current", "page");
        }
    });

    setupReels();

    const grid = document.querySelector(".project-grid");
    const projectPage = document.querySelector(".project-page");

    // Back buttons on project.html
    const backLinks = { "3d-projects": "3d.html", "motion-projects": "motion.html", "other-projects": "other.html" };
    Object.entries(backLinks).forEach(([id, page]) => {
        const button = document.getElementById(id);
        if (button) button.addEventListener("click", () => { window.location.href = page; });
    });

    // Only the grid pages and project page need the data
    if (!grid && !projectPage) return;

    fetch("data/projects.json")
        .then(response => {
            if (!response.ok) throw new Error("Could not load projects.json");
            return response.json();
        })
        .then(projects => {
            if (grid) showGrid(grid, projects);
            if (projectPage) showProject(projects);
        })
        .catch(error => {
            console.error(error);
            const target = grid || document.getElementById("project-title");
            target.textContent = "Sorry, the projects could not be loaded.";
        });
});

// ---------- DEMO REELS (index.html) ----------
// Each .reel-button has a data-video link. Clicking it loads that reel in the
// #video-container and highlights the button. The first reel is shown on load (without playing).
function setupReels() {
    const buttons = document.querySelectorAll(".reel-button");
    const container = document.getElementById("video-container");
    if (buttons.length === 0 || !container) return;

    function showReel(button, autoplay) {
        // Highlight only the chosen button
        buttons.forEach(other => other.setAttribute("aria-pressed", String(other === button)));

        const player = makeMedia(button.dataset.video || "", button.textContent.trim());
        if (autoplay && player.tagName === "IFRAME") {
            player.src += "?autoplay=1&rel=0";
            player.allow = "autoplay; " + player.allow;
        }
        container.replaceChildren(player);
    }

    buttons.forEach(button => {
        button.addEventListener("click", () => {
            if (button.getAttribute("aria-pressed") !== "true") showReel(button, false);   // change false to true to make reels start playing on their own
        });
    });

    showReel(buttons[0], false);
}

// Turns a YouTube or Vimeo link into an embeddable player address.
// Returns null for anything else (such as a file path).
function getEmbedUrl(src) {
    let url;
    try {
        url = new URL(src);
    } catch {
        return null; // a relative path like "media/clip.mp4"
    }

    const host = url.hostname.replace(/^(www|m)\./, "");
    let id = null;

    if (host === "youtu.be") {
        id = url.pathname.slice(1);
    } else if (host === "youtube.com") {
        id = url.searchParams.get("v");
        if (!id) {
            const match = url.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/);
            id = match ? match[1] : null;
        }
    }
    if (id) return "https://www.youtube-nocookie.com/embed/" + id;

    if (host === "vimeo.com") {
        const match = url.pathname.match(/(\d+)/);
        if (match) return "https://player.vimeo.com/video/" + match[1];
    }
    return null;
}

// Builds the right element for a link: a YouTube/Vimeo player, a video file,
// an image, or an empty gray box if nothing has been added yet.
function makeMedia(src, alt, loop = false) {
    if (!src) {
        const box = document.createElement("div");
        box.className = "placeholder";
        return box;
    }

    const embedUrl = getEmbedUrl(src);
    if (embedUrl) {
        const frame = document.createElement("iframe");
        frame.src = embedUrl;
        frame.title = alt;
        frame.className = "media-video";
        frame.loading = "lazy";
        frame.allow = "fullscreen; picture-in-picture";
        frame.allowFullscreen = true;
        return frame;
    }

    if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(src)) {
        const video = document.createElement("video");
        video.src = src;
        video.className = "media-video";
        video.setAttribute("aria-label", alt);
        if (loop) {
            // Short silent clips that play on their own, like a GIF
            video.autoplay = true;
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
        } else {
            video.controls = true;
            video.preload = "metadata";
        }
        return video;
    }

    const img = document.createElement("img");
    img.src = src;
    img.alt = alt;
    img.loading = "lazy";
    return img;
}

// Puts text into an element and turns any web address in it into a clickable link
function addTextWithLinks(element, text) {
    let last = 0;

    for (const match of text.matchAll(/https?:\/\/\S+/g)) {
        // Keep punctuation at the end of a sentence out of the link
        const url = match[0].replace(/[.,;:!?)"']+$/, "");

        element.append(text.slice(last, match.index));

        const link = document.createElement("a");
        link.href = url;
        link.textContent = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        element.append(link);

        last = match.index + url.length;
    }
    element.append(text.slice(last));
}

function showGrid(grid, projects) {
    // A grid with data-featured="id1,id2,..." (home page) shows exactly those projects, in that order.
    // Any other grid shows every project in its data-category.
    const featured = grid.dataset.featured;
    const list = featured
        ? featured.split(",").map(id => projects.find(project => project.id === id.trim())).filter(Boolean)
        : projects.filter(project => project.category === grid.dataset.category);

    // Tell the CSS how many cards there are, so the row always fills the width (3 cards, 4 cards, ...)
    if (featured) grid.style.setProperty("--count", list.length);

    list.forEach(project => {
            const card = document.createElement("a");
            card.className = "project-card";
            card.href = "project.html?id=" + encodeURIComponent(project.id);

            const text = document.createElement("div");
            text.className = "card-text";
            const title = document.createElement("h3");
            title.textContent = project.title;
            const description = document.createElement("p");
            description.textContent = project.description;
            text.append(title, description);

            card.append(makeMedia(project.thumbnail, project.title), text);
            grid.append(card);
        });
}

// Draws the process section, one block at a time, in the order they appear in the JSON
function showContent(container, blocks, title) {
    const zoomable = []; // every enlargeable image on the page, in order

    blocks.forEach(block => {
        if (block.type === "heading") {
            const heading = document.createElement("h3");
            heading.className = "section-heading";
            heading.textContent = block.text;
            container.append(heading);

        } else if (block.type === "text") {
            const paragraph = document.createElement("p");
            addTextWithLinks(paragraph, block.text);
            container.append(paragraph);

        } else if (block.type === "gallery") {
            const items = block.items || [];
            if (items.length === 0) return;

            const gallery = document.createElement("div");
            gallery.className = "gallery";
            const columns = block.columns || Math.min(items.length, 3);
            gallery.style.setProperty("--columns", columns);

            items.forEach((src, index) => {
                const media = makeMedia(src, title + " " + (index + 1), block.loop);
                if (media.tagName === "IMG") zoomable.push(media);
                gallery.append(media);
            });
            container.append(gallery);

        } else if (block.type === "section") {
            // A collapsible section. Its "content" is a list of the same kinds of blocks.
            const section = document.createElement("details");
            section.className = "section";
            section.setAttribute("name", "project-sections"); // opening one closes the others
            section.open = Boolean(block.open);

            const summary = document.createElement("summary");
            summary.textContent = block.title;

            const body = document.createElement("div");
            body.className = "section-body";
            showContent(body, block.content || [], title); // its images get their own viewer

            section.append(summary, body);
            container.append(section);
        }
    });

    makeZoomable(zoomable);
}

// ---------- IMAGE VIEWER (click an image to enlarge it) ----------

function makeZoomable(images) {
    images.forEach((image, index) => {
        image.classList.add("zoomable");
        image.tabIndex = 0;
        image.setAttribute("role", "button");
        image.setAttribute("aria-label", image.alt + " (open larger view)");

        image.addEventListener("click", () => openViewer(images, index));
        image.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openViewer(images, index);
            }
        });
    });
}

let viewer = null;       // the pop-up, built the first time it is needed
let viewerImages = [];   // the thumbnails being browsed
let viewerIndex = 0;
let viewerOpener = null; // the thumbnail to return focus to when closed

function createViewer() {
    const overlay = document.createElement("div");
    overlay.className = "lightbox";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Image viewer");
    overlay.innerHTML = `
        <button type="button" class="lightbox-close" aria-label="Close">&times;</button>
        <button type="button" class="lightbox-prev" aria-label="Previous image">&#8249;</button>
        <img class="lightbox-image" alt="">
        <button type="button" class="lightbox-next" aria-label="Next image">&#8250;</button>
        <p class="lightbox-count" aria-live="polite"></p>`;
    document.body.append(overlay);

    overlay.querySelector(".lightbox-close").addEventListener("click", closeViewer);
    overlay.querySelector(".lightbox-prev").addEventListener("click", () => stepViewer(-1));
    overlay.querySelector(".lightbox-next").addEventListener("click", () => stepViewer(1));

    // Clicking the dark area around the image closes it
    overlay.addEventListener("click", event => {
        if (event.target === overlay) closeViewer();
    });

    // Swipe left or right on a touch screen
    let touchStartX = null;
    overlay.addEventListener("touchstart", event => {
        touchStartX = event.changedTouches[0].clientX;
    }, { passive: true });
    overlay.addEventListener("touchend", event => {
        if (touchStartX === null) return;
        const distance = event.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(distance) > 50) stepViewer(distance > 0 ? -1 : 1);
    });

    document.addEventListener("keydown", event => {
        if (!overlay.classList.contains("open")) return;

        if (event.key === "Escape") closeViewer();
        else if (event.key === "ArrowLeft") stepViewer(-1);
        else if (event.key === "ArrowRight") stepViewer(1);
        else if (event.key === "Tab") {
            // Keep keyboard focus inside the pop-up while it is open
            const buttons = [...overlay.querySelectorAll("button")].filter(b => !b.hidden);
            const first = buttons[0];
            const last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    });

    return overlay;
}

function showViewerImage() {
    const source = viewerImages[viewerIndex];
    const image = viewer.querySelector(".lightbox-image");
    image.src = source.currentSrc || source.src;
    image.alt = source.alt;
    viewer.querySelector(".lightbox-count").textContent =
        (viewerIndex + 1) + " / " + viewerImages.length;

    // Start loading the neighbours so moving left and right feels instant
    [-1, 1].forEach(offset => {
        const neighbour = viewerImages[(viewerIndex + offset + viewerImages.length) % viewerImages.length];
        new Image().src = neighbour.currentSrc || neighbour.src;
    });
}

function stepViewer(direction) {
    if (viewerImages.length < 2) return;
    viewerIndex = (viewerIndex + direction + viewerImages.length) % viewerImages.length;
    showViewerImage();
}

function openViewer(images, index) {
    if (!viewer) viewer = createViewer();

    viewerImages = images;
    viewerIndex = index;
    viewerOpener = images[index];

    const single = images.length < 2;
    viewer.querySelector(".lightbox-prev").hidden = single;
    viewer.querySelector(".lightbox-next").hidden = single;

    showViewerImage();
    viewer.classList.add("open");
    document.body.style.overflow = "hidden"; // stop the page scrolling behind it
    viewer.querySelector(".lightbox-close").focus();
}

function closeViewer() {
    viewer.classList.remove("open");
    document.body.style.overflow = "";
    if (viewerOpener) viewerOpener.focus();
}

function showProject(projects) {
    const id = new URLSearchParams(window.location.search).get("id");
    const project = projects.find(item => item.id === id);
    const title = document.getElementById("project-title");

    if (!project) {
        title.textContent = "Project not found";
        return;
    }

    title.textContent = project.title;
    document.title = project.title + " | Keerthana Krishnakumar Juttu";
    addTextWithLinks(document.getElementById("project-description"), project.description);
    addTextWithLinks(document.getElementById("project-process"), project.process);

    // Main media at the top: the video if there is one, otherwise the "heroPhoto".
    // Projects with neither get no box at all.
    const hero = document.getElementById("project-video");
    if (project.video) {
        hero.replaceWith(makeMedia(project.video, project.title));
    } else if (project.heroPhoto) {
        const photo = makeMedia(project.heroPhoto, project.title);
        photo.className = "project-hero";
        hero.replaceWith(photo);
    } else {
        hero.remove();
    }

    // New format: "content" is a list of headings, text and galleries.
    // Old format: "images" still works and is shown as one gallery.
    const blocks = project.content || [{ type: "gallery", items: project.images || [] }];
    showContent(document.getElementById("project-images"), blocks, project.title);
}