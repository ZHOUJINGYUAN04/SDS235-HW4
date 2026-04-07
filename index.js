const mapWidth = 800;
const mapHeight = 480;

const chartWidth = 420;
const chartHeight = 310;
const chartLeft = 150;   // left margin for bar chart (country name labels)

const mapSvg = d3.select("#map")
    .attr("viewBox", `0 0 ${mapWidth} ${mapHeight}`)
    .attr("preserveAspectRatio", "xMidYMid meet");

const chartSvg = d3.select("#barchart")
    .attr("viewBox", `0 0 ${chartWidth} ${chartHeight}`)
    .attr("preserveAspectRatio", "xMidYMid meet");

const tooltip = d3.select("#tooltip");
const variableSelect = d3.select("#variable-select");
const regionSelect = d3.select("#region-select");
const countrySearch = d3.select("#country-search");
const detailsDiv = d3.select("#country-details");

const projection = d3.geoNaturalEarth1()
    .scale(145)
    .translate([mapWidth / 2, mapHeight / 2 + 10]);

const path = d3.geoPath().projection(projection);

let worldData;
let countryData = [];
let availableVariables = [];
let allColumns = [];

let selectedVariable = "gdp";
let selectedCountry = null;
let selectedRegion = "All";
let searchText = "";

Promise.all([
    d3.json("data/countries.geo.json"),
    d3.csv("data/country_data.csv")
]).then(([world, data]) => {
    worldData = world;

    data.forEach(d => {
        Object.keys(d).forEach(key => {
            if (d[key] !== "") {
                const num = +d[key];
                if (!isNaN(num) && key !== "name" && key !== "iso2" && key !== "region") {
                    d[key] = num;
                }
            }
        });

        if (typeof d.life_expectancy_male === "number" && typeof d.life_expectancy_female === "number") {
            d.life_expectancy = (d.life_expectancy_male + d.life_expectancy_female) / 2;
        }

        d.region = inferRegion(d);
    });

    countryData = data;
    allColumns = Object.keys(countryData[0]);

    availableVariables = allColumns.filter(key => {
        if (key === "name" || key === "iso2" || key === "region") return false;
        return countryData.some(d => typeof d[key] === "number" && !isNaN(d[key]));
    });

    const priority = ["gdp", "population", "life_expectancy"];
    const priorityVars = priority.filter(v => availableVariables.includes(v));
    const otherVars = availableVariables.filter(v => !priority.includes(v));
    availableVariables = [...priorityVars, ...otherVars];

    variableSelect.selectAll("option").remove();
    variableSelect.selectAll("option")
        .data(availableVariables)
        .enter()
        .append("option")
        .attr("value", d => d)
        .text(d => formatLabel(d));

    if (!availableVariables.includes(selectedVariable)) {
        selectedVariable = availableVariables[0];
    }
    variableSelect.property("value", selectedVariable);

    buildRegionDropdown();
    drawAll();

    variableSelect.on("change", function() {
        selectedVariable = this.value;
        drawAll();
    });

    regionSelect.on("change", function() {
        selectedRegion = this.value;
        drawAll();
    });

    const suggestionsList = document.getElementById("search-suggestions");
    let activeSuggestionIndex = -1;

    function showSuggestions(query) {
        suggestionsList.innerHTML = "";
        activeSuggestionIndex = -1;

        if (!query) {
            suggestionsList.style.display = "none";
            return;
        }

        const matches = countryData
            .map(d => d.name)
            .filter(name => name.toLowerCase().includes(query))
            .slice(0, 10);

        if (matches.length === 0) {
            suggestionsList.style.display = "none";
            return;
        }

        matches.forEach(name => {
            const li = document.createElement("li");
            // Bold the matching portion
            const idx = name.toLowerCase().indexOf(query);
            li.innerHTML =
                name.slice(0, idx) +
                `<span class="match-highlight">${name.slice(idx, idx + query.length)}</span>` +
                name.slice(idx + query.length);

            li.addEventListener("mousedown", () => {
                // mousedown fires before blur so we can act before the list hides
                document.getElementById("country-search").value = name;
                searchText = name.toLowerCase();
                selectedCountry = countryData.find(d => d.name === name) || null;
                suggestionsList.style.display = "none";
                drawAll();
            });
            suggestionsList.appendChild(li);
        });

        suggestionsList.style.display = "block";
    }

    countrySearch.on("input", function() {
        searchText = this.value.trim().toLowerCase();
        showSuggestions(searchText);
        drawAll();
    });

    countrySearch.on("keydown", function(event) {
        const items = suggestionsList.querySelectorAll("li");
        if (!items.length) return;

        if (event.key === "ArrowDown") {
            event.preventDefault();
            activeSuggestionIndex = Math.min(activeSuggestionIndex + 1, items.length - 1);
            items.forEach((li, i) => li.classList.toggle("active", i === activeSuggestionIndex));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            activeSuggestionIndex = Math.max(activeSuggestionIndex - 1, 0);
            items.forEach((li, i) => li.classList.toggle("active", i === activeSuggestionIndex));
        } else if (event.key === "Enter") {
            if (activeSuggestionIndex >= 0 && items[activeSuggestionIndex]) {
                items[activeSuggestionIndex].dispatchEvent(new MouseEvent("mousedown"));
            } else {
                document.getElementById("search-btn").click();
            }
            suggestionsList.style.display = "none";
        } else if (event.key === "Escape") {
            suggestionsList.style.display = "none";
        }
    });

    countrySearch.on("blur", function() {
        // Small delay so mousedown on a suggestion fires first
        setTimeout(() => { suggestionsList.style.display = "none"; }, 150);
    });

    countrySearch.on("focus", function() {
        if (this.value.trim()) showSuggestions(this.value.trim().toLowerCase());
    });

    // Go button: confirm the top suggestion or exact match
    d3.select("#search-btn").on("click", () => {
        const query = document.getElementById("country-search").value.trim().toLowerCase();
        if (!query) return;

        // Try exact match first, then first partial match
        const match =
            countryData.find(d => d.name.toLowerCase() === query) ||
            countryData.find(d => d.name.toLowerCase().includes(query));

        if (match) {
            document.getElementById("country-search").value = match.name;
            searchText = match.name.toLowerCase();
            selectedCountry = match;
        } else {
            searchText = query;
            selectedCountry = null;
        }
        suggestionsList.style.display = "none";
        drawAll();
    });

    d3.select("#clear-btn").on("click", () => {
        selectedCountry = null;
        searchText = "";
        document.getElementById("country-search").value = "";
        suggestionsList.style.display = "none";
        drawAll();
    });
});

function buildRegionDropdown() {
    const regions = ["All", ...new Set(countryData.map(d => d.region).filter(Boolean))];

    regionSelect.selectAll("option").remove();
    regionSelect.selectAll("option")
        .data(regions)
        .enter()
        .append("option")
        .attr("value", d => d)
        .text(d => d);
}

function getFilteredData() {
    return countryData.filter(d => {
        const matchesRegion = selectedRegion === "All" || d.region === selectedRegion;
        const matchesSearch = !searchText || d.name.toLowerCase().includes(searchText);
        return matchesRegion && matchesSearch;
    });
}

function drawAll() {
    drawMap(selectedVariable);
    drawBarChart(selectedVariable);
    updateDetailsPanel();
}

function drawMap(variable) {
    mapSvg.selectAll("*").remove();

    const filteredData = getFilteredData();
    const dataMap = new Map(countryData.map(d => [d.name, d]));
    const filteredNames = new Set(filteredData.map(d => d.name));

    const values = filteredData
        .map(d => d[variable])
        .filter(v => typeof v === "number" && !isNaN(v));

    const minVal = values.length ? d3.min(values) : 0;
    const maxVal = values.length ? d3.max(values) : 1;

    // Use log scale when data spans more than 2 orders of magnitude
    // and all values are positive (log requires positive domain)
    const useLog = minVal > 0 && maxVal / minVal > 100;

    const color = useLog
        ? d3.scaleSequentialLog().domain([minVal, maxVal]).interpolator(d3.interpolateBlues)
        : d3.scaleSequential().domain([minVal, maxVal]).interpolator(d3.interpolateBlues);

    // Ocean background (geospatial context)
    mapSvg.append("path")
        .datum({type: "Sphere"})
        .attr("d", path)
        .attr("fill", "#d0e8f5")
        .attr("stroke", "#aaa")
        .attr("stroke-width", 0.5);

    // Latitude/longitude graticule lines
    const graticule = d3.geoGraticule();
    mapSvg.append("path")
        .datum(graticule())
        .attr("d", path)
        .attr("fill", "none")
        .attr("stroke", "#b0cce0")
        .attr("stroke-width", 0.3);

    mapSvg.selectAll("path.country")  // scoped to country class only
        .data(worldData.features)
        .enter()
        .append("path")
        .attr("class", d => {
            const classes = ["country"];
            if (selectedCountry && d.properties.name === selectedCountry.name) {
                classes.push("selected");
            }
            if (filteredNames.size > 0 && !filteredNames.has(d.properties.name)) {
                classes.push("dimmed");
            }
            return classes.join(" ");
        })
        .attr("d", path)
        .attr("fill", d => {
            const country = dataMap.get(d.properties.name);
            if (!country || !filteredNames.has(d.properties.name)) return "#e3e3e3";
            return typeof country[variable] === "number" && !isNaN(country[variable])
                ? color(country[variable])
                : "#ddd";
        })
        .on("mouseover", (event, d) => {
            const country = dataMap.get(d.properties.name);

            tooltip
                .style("opacity", 1)
                .html(`
                    <strong>${d.properties.name}</strong><br>
                    Region: ${country?.region || "Unknown"}<br>
                    ${formatLabel(variable)}:
                    ${
                        country && typeof country[variable] === "number" && !isNaN(country[variable])
                            ? formatValue(variable, country[variable])
                            : "No data"
                    }
                `)
                .style("left", (event.pageX + 12) + "px")
                .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", () => {
            tooltip.style("opacity", 0);
        })
        .on("click", (event, d) => {
            const country = dataMap.get(d.properties.name);
            if (country) {
                selectedCountry = country;
                drawAll();
            }
        });

    mapSvg.append("text")
        .attr("x", 16)
        .attr("y", 24)
        .attr("font-size", 14)
        .attr("font-weight", "bold")
        .text(`World Map: ${formatLabel(variable)}`);

    drawLegend(color, minVal, maxVal, useLog);
}

function drawLegend(colorScale, minVal, maxVal, useLog) {
    const legendWidth = 320;
    const legendHeight = 12;
    const legendX = mapWidth - legendWidth - 20;  // right-aligned with 20px margin
    const legendY = mapHeight - 90;

    // Legend title with scale type indicator
    mapSvg.append("text")
        .attr("class", "legend-label")
        .attr("x", legendX)
        .attr("y", legendY - 26)
        .attr("font-weight", "bold")
        .text(formatLabel(selectedVariable));

    if (useLog) {
        mapSvg.append("text")
            .attr("class", "legend-label")
            .attr("x", legendX)
            .attr("y", legendY - 12)
            .attr("font-size", 10)
            .attr("fill", "#888")
            .text("(log scale)");
    }

    const defs = mapSvg.append("defs");
    const gradient = defs.append("linearGradient")
        .attr("id", "legend-gradient")
        .attr("x1", "0%")
        .attr("x2", "100%")
        .attr("y1", "0%")
        .attr("y2", "0%");

    // For log scale, sample stops at log-evenly-spaced values so the
    // gradient accurately represents the color mapping
    const nStops = 20;
    const stops = d3.range(nStops + 1).map(i => i / nStops);
    gradient.selectAll("stop")
        .data(stops)
        .enter()
        .append("stop")
        .attr("offset", d => `${d * 100}%`)
        .attr("stop-color", d => {
            const val = useLog
                ? Math.exp(Math.log(minVal) + d * (Math.log(maxVal) - Math.log(minVal)))
                : minVal + d * (maxVal - minVal);
            return colorScale(val);
        });

    mapSvg.append("rect")
        .attr("x", legendX)
        .attr("y", legendY)
        .attr("width", legendWidth)
        .attr("height", legendHeight)
        .attr("fill", "url(#legend-gradient)")
        .attr("stroke", "#ccc");

    // Tick marks: for log scale, keep at most 6 ticks spaced to avoid overlap;
    // for linear show min, midpoint, max
    const tickValues = useLog
        ? (() => {
            const logMin = Math.log10(minVal);
            const logMax = Math.log10(maxVal);
            let ticks = [];
            for (let p = Math.ceil(logMin); p <= Math.floor(logMax); p++) {
                ticks.push(Math.pow(10, p));
            }
            // Thin out if too many — keep every 2nd power of 10
            if (ticks.length > 6) {
                ticks = ticks.filter((_, i) => i % 2 === 0);
            }
            // Always include min and max
            if (ticks[0] !== minVal) ticks.unshift(minVal);
            if (ticks[ticks.length - 1] !== maxVal) ticks.push(maxVal);
            return ticks;
        })()
        : [minVal, (minVal + maxVal) / 2, maxVal];

    tickValues.forEach(val => {
        const t = useLog
            ? (Math.log(val) - Math.log(minVal)) / (Math.log(maxVal) - Math.log(minVal))
            : (val - minVal) / (maxVal - minVal);
        const xPos = legendX + t * legendWidth;

        // Tick line
        mapSvg.append("line")
            .attr("x1", xPos).attr("x2", xPos)
            .attr("y1", legendY + legendHeight)
            .attr("y2", legendY + legendHeight + 4)
            .attr("stroke", "#555")
            .attr("stroke-width", 1);

        // Tick label
        const isFirst = val === tickValues[0];
        const isLast = val === tickValues[tickValues.length - 1];
        mapSvg.append("text")
            .attr("class", "legend-label")
            .attr("x", xPos)
            .attr("y", legendY + legendHeight + 15)
            .attr("text-anchor", isFirst ? "start" : isLast ? "end" : "middle")
            .text(formatAxisTick(selectedVariable, val));
    });

    // No data swatch
    mapSvg.append("rect")
        .attr("x", legendX)
        .attr("y", legendY + legendHeight + 26)
        .attr("width", 14)
        .attr("height", 14)
        .attr("fill", "#ddd")
        .attr("stroke", "#ccc");

    mapSvg.append("text")
        .attr("class", "legend-label")
        .attr("x", legendX + 20)
        .attr("y", legendY + legendHeight + 37)
        .text("No data");
}

function drawBarChart(variable) {
    chartSvg.selectAll("*").remove();

    const filtered = getFilteredData()
        .filter(d => typeof d[variable] === "number" && !isNaN(d[variable]))
        .sort((a, b) => b[variable] - a[variable])
        .slice(0, 12);

    if (filtered.length === 0) {
        chartSvg.append("text")
            .attr("x", chartWidth / 2)
            .attr("y", chartHeight / 2)
            .attr("text-anchor", "middle")
            .attr("fill", "#888")
            .text("No data for selected filters");
        return;
    }

    const barMax = d3.max(filtered, d => d[variable]);
    const barMin = d3.min(filtered, d => d[variable]);

    const barUseLog = barMin > 0 && barMax / barMin > 100;
    const barColor = barUseLog
        ? d3.scaleSequentialLog().domain([barMin, barMax]).interpolator(d3.interpolateBlues)
        : d3.scaleSequential().domain([barMin, barMax]).interpolator(d3.interpolateBlues);

    const x = d3.scaleLinear()
        .domain([0, barMax || 1])
        .nice()
        .range([chartLeft, chartWidth - 20]);

    const y = d3.scaleBand()
        .domain(filtered.map(d => d.name))
        .range([45, chartHeight - 35])
        .padding(0.2);

    // Y-axis (country names) + axis title
    chartSvg.append("g")
        .attr("transform", `translate(${chartLeft},0)`)
        .call(d3.axisLeft(y).tickSize(0));

    chartSvg.append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -((45 + chartHeight - 35) / 2))
        .attr("y", 11)
        .attr("text-anchor", "middle")
        .attr("font-size", 10)
        .attr("fill", "#555")
        .text("Country");

    // X-axis (values) with unit-aware tick labels
    chartSvg.append("g")
        .attr("transform", `translate(0,${chartHeight - 35})`)
        .call(d3.axisBottom(x).ticks(4).tickFormat(v => formatAxisTick(variable, v)));

    chartSvg.selectAll(".bar")
        .data(filtered)
        .enter()
        .append("rect")
        .attr("class", d => {
            const classes = ["bar"];
            if (selectedCountry && d.name === selectedCountry.name) classes.push("selected");
            if (selectedCountry && d.name !== selectedCountry.name) classes.push("dimmed");
            return classes.join(" ");
        })
        .attr("x", chartLeft)
        .attr("y", d => y(d.name))
        .attr("width", d => x(d[variable]) - chartLeft)
        .attr("height", y.bandwidth())
        .attr("fill", d => barColor(d[variable]))
        .on("mouseover", (event, d) => {
            tooltip
                .style("opacity", 1)
                .html(`
                    <strong>${d.name}</strong><br>
                    Region: ${d.region}<br>
                    ${formatLabel(variable)}: ${formatValue(variable, d[variable])}
                `)
                .style("left", (event.pageX + 12) + "px")
                .style("top", (event.pageY - 28) + "px");
        })
        .on("mouseout", () => tooltip.style("opacity", 0))
        .on("click", (event, d) => {
            selectedCountry = d;
            drawAll();
        });

    chartSvg.selectAll(".label")
        .data(filtered)
        .enter()
        .append("text")
        .attr("x", d => x(d[variable]) + 4)
        .attr("y", d => y(d.name) + y.bandwidth() / 2 + 4)
        .attr("font-size", 9)
        .text(d => formatValue(variable, d[variable]));

    chartSvg.append("text")
        .attr("x", chartWidth / 2)
        .attr("y", 22)
        .attr("text-anchor", "middle")
        .attr("font-size", 14)
        .attr("font-weight", "bold")
        .text(`Top Countries: ${formatLabel(variable)}`);

    // X-axis label
    chartSvg.append("text")
        .attr("x", (chartLeft + chartWidth - 20) / 2)
        .attr("y", chartHeight - 2)
        .attr("text-anchor", "middle")
        .attr("font-size", 11)
        .attr("fill", "#555")
        .text(formatLabel(variable));
}

function updateDetailsPanel() {
    detailsDiv.html("");

    if (!selectedCountry) {
        detailsDiv.html(`<p class="placeholder">Click a country to see all information from the dataset.</p>`);
        return;
    }

    detailsDiv.append("h3")
        .attr("class", "details-title")
        .text(selectedCountry.name);

    const table = detailsDiv.append("table");
    const tbody = table.append("tbody");

    allColumns.forEach(key => {
        const row = tbody.append("tr");
        row.append("th").text(formatLabel(key));
        row.append("td").text(formatDetailValue(key, selectedCountry[key]));
    });
}

function inferRegion(d) {
    if (d.region) return d.region;
    if (d.continent) return d.continent;

    const regionMap = {
        "United States": "North America",
        "Canada": "North America",
        "Mexico": "North America",
        "Brazil": "South America",
        "Argentina": "South America",
        "Chile": "South America",
        "United Kingdom": "Europe",
        "France": "Europe",
        "Germany": "Europe",
        "Italy": "Europe",
        "Spain": "Europe",
        "China": "Asia",
        "Japan": "Asia",
        "India": "Asia",
        "South Korea": "Asia",
        "Singapore": "Asia",
        "Australia": "Oceania",
        "New Zealand": "Oceania",
        "South Africa": "Africa",
        "Egypt": "Africa",
        "Nigeria": "Africa"
    };

    return regionMap[d.name] || "Other";
}

function formatLabel(variable) {
    return variable
        .replaceAll("_", " ")
        .replace(/\b\w/g, c => c.toUpperCase());
}

function formatValue(variable, value) {
    if (value === undefined || value === null || value === "") return "No data";
    if (typeof value !== "number" || isNaN(value)) return value;

    const lower = variable.toLowerCase();

    if (lower.includes("population")) return d3.format(",.0f")(value) + " people";
    if (lower.includes("gdp")) return "$" + d3.format(",.0f")(value) + "M USD";
    if (lower.includes("emission")) return d3.format(",.2f")(value) + " Mt CO\u2082";
    if (lower.includes("life_expectancy")) return d3.format(".1f")(value) + " yrs";
    if (lower.includes("unemployment")) return d3.format(".1f")(value) + "%";
    if (lower.includes("surface_area")) return d3.format(",.0f")(value) + " km\u00B2";
    if (lower.includes("imports") || lower.includes("exports")) return "$" + d3.format(",.0f")(value) + "M USD";

    if (Math.abs(value) >= 1000) return d3.format(",.0f")(value);
    return d3.format(".2f")(value);
}

function formatAxisTick(variable, value) {
    if (value === 0) return "0";
    const lower = variable.toLowerCase();
    const si = d3.format(".2s")(value).replace("G", "B"); // 1.2k, 3.4M, 1.2B
    if (lower.includes("gdp") || lower.includes("imports") || lower.includes("exports")) {
        return "$" + si;
    }
    if (lower.includes("population")) return si;
    if (lower.includes("life_expectancy")) return d3.format(".0f")(value) + " yr";
    if (lower.includes("unemployment")) return d3.format(".0f")(value) + "%";
    if (lower.includes("surface_area")) return si + " km²";
    return si;
}

function formatDetailValue(key, value) {
    if (value === undefined || value === null || value === "") return "No data";
    if (typeof value === "number" && !isNaN(value)) return formatValue(key, value);
    return value;
}