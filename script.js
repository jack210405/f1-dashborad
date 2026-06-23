const API_BASE = "https://api.jolpi.ca/ergast/f1";

const teamColors = {
    "Ferrari": "#E80020", "Red Bull": "#3671C6", "Mercedes": "#27F4D2",
    "McLaren": "#FF8000", "Aston Martin": "#229971", "Alpine": "#0093CC",
    "Williams": "#64C4FF", "RB F1 Team": "#6692FF", "Sauber": "#52E252",
    "Haas F1 Team": "#B6BABD", "Renault": "#FFF500", "Racing Point": "#F596C8",
    "AlphaTauri": "#2B4562", "Alfa Romeo": "#900000", "Toro Rosso": "#0000FF",
    "Lotus": "#FFB800", "Benetton": "#00A0DE"
};

// Mappa nazionalità (demonimi usati dall'API Ergast) -> bandiera emoji
const nationalityFlags = {
    "British": "🇬🇧", "German": "🇩🇪", "Dutch": "🇳🇱", "Spanish": "🇪🇸",
    "Finnish": "🇫🇮", "Australian": "🇦🇺", "French": "🇫🇷", "Italian": "🇮🇹",
    "Brazilian": "🇧🇷", "Canadian": "🇨🇦", "Mexican": "🇲🇽", "Japanese": "🇯🇵",
    "Thai": "🇹🇭", "Monegasque": "🇲🇨", "Danish": "🇩🇰", "Polish": "🇵🇱",
    "Russian": "🇷🇺", "American": "🇺🇸", "Austrian": "🇦🇹", "Belgian": "🇧🇪",
    "Swiss": "🇨🇭", "Swedish": "🇸🇪", "New Zealander": "🇳🇿", "South African": "🇿🇦",
    "Argentine": "🇦🇷", "Colombian": "🇨🇴", "Venezuelan": "🇻🇪", "Indian": "🇮🇳",
    "Chinese": "🇨🇳", "Indonesian": "🇮🇩", "Hungarian": "🇭🇺", "Czech": "🇨🇿",
    "Irish": "🇮🇪", "Portuguese": "🇵🇹", "Malaysian": "🇲🇾", "Uruguayan": "🇺🇾",
    "Liechtensteiner": "🇱🇮", "Rhodesian": "🇿🇼", "American-Italian": "🇺🇸"
};

function getFlag(nationality) {
    return nationalityFlags[nationality] || "🏁";
}

async function getDriverPhoto(driverName) {
    const specialCases = {
        "Carlos Sainz": "Carlos Sainz Jr.",
        "Max Verstappen": "Max Verstappen",
        "Mick Schumacher": "Mick Schumacher"
    };

    try {
        let searchQuery = specialCases[driverName] || `${driverName} (racing driver)`;
        let url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(searchQuery)}&prop=pageimages&format=json&pithumbsize=200&redirects=1&origin=*`;

        let response = await fetch(url);
        let data = await response.json();
        let pages = data.query.pages;
        let pageId = Object.keys(pages)[0];

        if (pageId === "-1" || !pages[pageId].thumbnail) {
            url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(driverName)}&prop=pageimages&format=json&pithumbsize=200&redirects=1&origin=*`;
            response = await fetch(url);
            data = await response.json();
            pages = data.query.pages;
            pageId = Object.keys(pages)[0];
        }

        if (pageId !== "-1" && pages[pageId].thumbnail) {
            return pages[pageId].thumbnail.source;
        }
    } catch (e) {
        console.error("Errore foto:", e);
    }
    return "https://www.formula1.com/content/dam/fom-website/2018-redesign-assets/drivers/driver_fallback_image.png";
}

// Recupera in parallelo le foto di un elenco di nomi piloti.
// Usa allSettled cosi' un singolo fallimento non blocca le altre.
async function getDriverPhotosBulk(names) {
    const uniqueNames = [...new Set(names)];
    const results = await Promise.allSettled(uniqueNames.map(name => getDriverPhoto(name)));
    const photoMap = {};
    uniqueNames.forEach((name, idx) => {
        photoMap[name] = results[idx].status === "fulfilled"
            ? results[idx].value
            : "https://www.formula1.com/content/dam/fom-website/2018-redesign-assets/drivers/driver_fallback_image.png";
    });
    return photoMap;
}

function setupYears() {
    const yearSelect = document.getElementById('yearSelect');
    const currentYear = new Date().getFullYear();
    for (let y = currentYear; y >= 1950; y--) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.text = y;
        yearSelect.appendChild(opt);
    }
}

async function loadCalendar() {
    const year = document.getElementById('yearSelect').value;
    const raceSelect = document.getElementById('raceSelect');
    raceSelect.innerHTML = "<option>Caricamento...</option>";

    try {
        const res = await fetch(`${API_BASE}/${year}.json`);
        const data = await res.json();
        const races = data.MRData.RaceTable.Races;

        raceSelect.innerHTML = "";
        races.forEach(r => {
            const opt = document.createElement('option');
            opt.value = r.round;
            opt.text = `${r.round}. ${r.raceName}`;
            raceSelect.appendChild(opt);
        });

        // IMPOSTAZIONE DEFAULT: seleziona l'ultimo GP gia' disputato.
        // Per l'anno in corso: l'ultima gara con data <= oggi.
        // Per le stagioni passate: l'ultima gara del calendario.
        const today = new Date();
        let defaultIndex = 0;

        if (parseInt(year, 10) === today.getFullYear()) {
            let lastPastIndex = -1;
            races.forEach((r, idx) => {
                const raceDate = new Date(r.date);
                if (raceDate <= today) lastPastIndex = idx;
            });
            defaultIndex = lastPastIndex >= 0 ? lastPastIndex : 0;
        } else {
            defaultIndex = races.length - 1;
        }

        raceSelect.selectedIndex = defaultIndex;

    } catch (e) {
        raceSelect.innerHTML = "<option>Errore</option>";
    }
}

// Converte "M:SS.mmm" o "SS.mmm" in millisecondi
function timeToMillis(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return null;
    const parts = timeStr.split(':');
    if (parts.length > 1) {
        const mins = parseFloat(parts[0]);
        const secs = parseFloat(parts[1]);
        if (isNaN(mins) || isNaN(secs)) return null;
        return (mins * 60 + secs) * 1000;
    }
    const v = parseFloat(parts[0]);
    return isNaN(v) ? null : v * 1000;
}

// Estrae i millisecondi di gap dall'oggetto Time dell'API, se disponibili
function extractMillis(timeObj) {
    if (!timeObj || timeObj.millis === undefined || timeObj.millis === null) return null;
    const v = parseInt(timeObj.millis, 10);
    return isNaN(v) ? null : v;
}

// Formatta i millisecondi in stringa "+S.mmm"
function formatGap(millis) {
    if (millis === null || isNaN(millis)) return "";
    return "+" + (millis / 1000).toFixed(3);
}

function podiumClass(position) {
    const p = parseInt(position, 10);
    if (p === 1) return "podium-1";
    if (p === 2) return "podium-2";
    if (p === 3) return "podium-3";
    return "";
}

function driverCardTemplate({ position, photoUrl, fullName, nationality, teamName, color, permanentNumber, mainTime, intervalText, points, animDelay }) {
    return `
        <div class="driver-card ${podiumClass(position)}" style="border-left-color: ${color}; animation-delay: ${animDelay}s">
            ${permanentNumber ? `<div class="bg-number">${permanentNumber}</div>` : ""}
            <div class="pos">${position}</div>
            <div class="img-container">
                <img src="${photoUrl}" class="driver-img" alt="${fullName}" loading="lazy">
            </div>
            <div class="info">
                <div class="d-name"><span class="flag">${getFlag(nationality)}</span> ${fullName}</div>
                <div class="t-name" style="color:${color}">${teamName}</div>
                ${points !== undefined ? `<div class="points">${points} PT</div>` : ""}
            </div>
            <div class="timing">
                <div class="main-time">${mainTime}</div>
                <div class="gap">${intervalText}</div>
            </div>
        </div>
    `;
}

function constructorCardTemplate({ position, teamName, color, points, wins, animDelay }) {
    const initials = teamName.split(" ").map(w => w[0]).join("").slice(0, 3).toUpperCase();
    return `
        <div class="constructor-card ${podiumClass(position)}" style="border-left-color: ${color}; animation-delay: ${animDelay}s">
            <div class="pos">${position}</div>
            <div class="team-block" style="background:${color}">${initials}</div>
            <div class="info">
                <div class="d-name">${teamName}</div>
                <div class="t-name">${wins} vittorie</div>
            </div>
            <div class="timing">
                <div class="main-time">${points} PT</div>
            </div>
        </div>
    `;
}

async function renderResults(results, type) {
    const grid = document.getElementById('results-grid');
    const names = results.map(item => `${item.Driver.givenName} ${item.Driver.familyName}`);
    const photoMap = await getDriverPhotosBulk(names);

    let previousMillis = null;
    const cardsHtml = results.map((item, idx) => {
        const driver = item.Driver;
        const fullName = `${driver.givenName} ${driver.familyName}`;
        const photoUrl = photoMap[fullName];
        const color = teamColors[item.Constructor.name] || "#444";

        let mainTime = "";
        let intervalText = "";

        if (type === 'qualifying') {
            mainTime = item.Q3 || item.Q2 || item.Q1 || "N/A";
            const currentMillis = timeToMillis(mainTime);
            if (previousMillis !== null && currentMillis !== null) {
                intervalText = "INT: " + formatGap(currentMillis - previousMillis);
            }
            previousMillis = currentMillis;
        } else {
            mainTime = item.Time ? item.Time.time : item.status;

            if (item.position === "1") {
                intervalText = "LEADER";
                previousMillis = extractMillis(item.Time);
            } else if (item.Time) {
                const currentMillis = extractMillis(item.Time);
                if (currentMillis !== null && previousMillis !== null) {
                    intervalText = "INT: " + formatGap(currentMillis - previousMillis);
                    previousMillis = currentMillis;
                } else if (item.Time.time && item.Time.time.startsWith('+')) {
                    // Fallback: l'API a volte fornisce solo il gap formattato senza millis,
                    // in quel caso mostriamo direttamente quel valore senza poter calcolare l'intervallo puntuale.
                    intervalText = item.Time.time;
                    previousMillis = null;
                } else {
                    intervalText = "—";
                    previousMillis = null;
                }
            } else {
                // Ritirato, doppiato senza tempo registrato, ecc.
                intervalText = item.status || "—";
                previousMillis = null;
            }
        }

        return driverCardTemplate({
            position: item.position,
            photoUrl,
            fullName,
            nationality: driver.nationality,
            teamName: item.Constructor.name,
            color,
            permanentNumber: driver.permanentNumber,
            mainTime,
            intervalText,
            points: type === 'results' ? item.points : undefined,
            animDelay: (idx * 0.04).toFixed(2)
        });
    });

    grid.innerHTML = cardsHtml.join("");
}

function renderDriverStandings(standingsList) {
    const grid = document.getElementById('results-grid');
    const names = standingsList.map(item => `${item.Driver.givenName} ${item.Driver.familyName}`);

    return getDriverPhotosBulk(names).then(photoMap => {
        const cardsHtml = standingsList.map((item, idx) => {
            const driver = item.Driver;
            const fullName = `${driver.givenName} ${driver.familyName}`;
            const teamName = item.Constructors[item.Constructors.length - 1].name;
            const color = teamColors[teamName] || "#444";

            return driverCardTemplate({
                position: item.position,
                photoUrl: photoMap[fullName],
                fullName,
                nationality: driver.nationality,
                teamName,
                color,
                permanentNumber: driver.permanentNumber,
                mainTime: `${item.points} PT`,
                intervalText: `${item.wins} vittorie`,
                points: undefined,
                animDelay: (idx * 0.04).toFixed(2)
            });
        });
        grid.innerHTML = cardsHtml.join("");
    });
}

function renderConstructorStandings(standingsList) {
    const grid = document.getElementById('results-grid');
    const cardsHtml = standingsList.map((item, idx) => {
        const teamName = item.Constructor.name;
        const color = teamColors[teamName] || "#444";
        return constructorCardTemplate({
            position: item.position,
            teamName,
            color,
            points: item.points,
            wins: item.wins,
            animDelay: (idx * 0.04).toFixed(2)
        });
    });
    grid.innerHTML = cardsHtml.join("");
}

async function loadSessionData() {
    const year = document.getElementById('yearSelect').value;
    const round = document.getElementById('raceSelect').value;
    const type = document.getElementById('sessionSelect').value;
    const grid = document.getElementById('results-grid');
    const loader = document.getElementById('loader');
    const btn = document.getElementById('btnLoad');

    loader.style.display = 'flex';
    grid.innerHTML = "";
    btn.disabled = true;

    try {
        if (type === 'results' || type === 'qualifying') {
            const res = await fetch(`${API_BASE}/${year}/${round}/${type}.json`);
            const data = await res.json();
            const race = data.MRData.RaceTable.Races[0];

            if (!race) {
                grid.innerHTML = "<p class='empty-msg'>Dati non disponibili.</p>";
            } else {
                const results = type === 'qualifying' ? race.QualifyingResults : race.Results;
                await renderResults(results, type);
            }
        } else if (type === 'driverStandings') {
            const res = await fetch(`${API_BASE}/${year}/${round}/driverStandings.json`);
            const data = await res.json();
            const list = data.MRData.StandingsTable.StandingsLists[0];

            if (!list) {
                grid.innerHTML = "<p class='empty-msg'>Classifica non disponibile.</p>";
            } else {
                await renderDriverStandings(list.DriverStandings);
            }
        } else if (type === 'constructorStandings') {
            const res = await fetch(`${API_BASE}/${year}/${round}/constructorStandings.json`);
            const data = await res.json();
            const list = data.MRData.StandingsTable.StandingsLists[0];

            if (!list) {
                grid.innerHTML = "<p class='empty-msg'>Classifica non disponibile.</p>";
            } else {
                renderConstructorStandings(list.ConstructorStandings);
            }
        }
    } catch (error) {
        console.error(error);
        grid.innerHTML = "<p class='error-msg'>Errore caricamento dati.</p>";
    }

    loader.style.display = 'none';
    btn.disabled = false;
}

document.addEventListener('DOMContentLoaded', async () => {
    setupYears();
    await loadCalendar();
    document.getElementById('yearSelect').addEventListener('change', loadCalendar);
    document.getElementById('btnLoad').addEventListener('click', loadSessionData);
    // Mostra subito i risultati dell'ultimo GP disponibile all'avvio
    loadSessionData();
});