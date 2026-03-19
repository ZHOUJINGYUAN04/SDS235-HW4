const mapWidth = 1200;
const mapHeight = 650;

const chartWidth = 760;
const chartHeight = 420;

const mapSvg = d3.select("#map")
    .attr("width", mapWidth)
    .attr("height", mapHeight);

const chartSvg = d3.select("#barchart")
    .attr("width", chartWidth)
    .attr("height", chartHeight);

const tooltip = d3.select("#tooltip");
const variableSelect = d3.select("#variable-select");
const regionSelect = d3.select("#region-select");
const countrySearch = d3.select("#country-search");
const detailsDiv = d3.select("#country-details");

const projection = d3.geoNaturalEarth1()
    .scale(190)
    .translate([mapWidth / 2, mapHeight / 2 + 20]);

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

        if (!isNaN(d.life_expectancy_male) && !isNaN(d.life_expectancy_female)) {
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

    countrySearch.on("input", function() {
        searchText = this.value.trim().toLowerCase();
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

    const minVal = d3.min(values);
    const maxVal = d3.max(values);

    const color = d3.scaleSequential()
        .domain([minVal, maxVal])
        .interpolator(d3.interpolateBlues);

    mapSvg.selectAll("path")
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
        .attr("x", 20)
        .attr("y", 30)
        .attr("font-size", 18)
        .attr("font-weight", "bold")
        .text(`World Map: ${formatLabel(variable)}`);

    drawLegend(color, minVal, maxVal);
}

function drawLegend(colorScale, minVal, maxVal) {
    const legendWidth = 220;
    const legendHeight = 14;
    const legendX = mapWidth - 280;
    const legendY = mapHeight - 50;

    const defs = mapSvg.append("defs");
    const gradient = defs.append("linearGradient")
        .attr("id", "legend-gradient")
        .attr("x1", "0%")
        .attr("x2", "100%")
        .attr("y1", "0%")
        .attr("y2", "0%");

    const stops = d3.range(0, 1.01, 0.1);
    gradient.selectAll("stop")
        .data(stops)
        .enter()
        .append("stop")
        .attr("offset", d => `${d * 100}%`)
        .attr("stop-color", d => colorScale(minVal + d * (maxVal - minVal)));

    mapSvg.append("rect")
        .attr("x", legendX)
        .attr("y", legendY)
        .attr("width", legendWidth)
        .attr("height", legendHeight)
        .attr("fill", "url(#legend-gradient)")
        .attr("stroke", "#ccc");

    mapSvg.append("text")
        .attr("class", "legend-label")
        .attr("x", legendX)
        .attr("y", legendY - 6)
        .text(formatValue(selectedVariable, minVal));

    mapSvg.append("text")
        .attr("class", "legend-label")
        .attr("x", legendX + legendWidth)
        .attr("y", legendY - 6)
        .attr("text-anchor", "end")
        .text(formatValue(selectedVariable, maxVal));
}

function drawBarChart(variable) {
    chartSvg.selectAll("*").remove();

    const filtered = getFilteredData()
        .filter(d => typeof d[variable] === "number" && !isNaN(d[variable]))
        .sort((a, b) => b[variable] - a[variable])
        .slice(0, 12);

    const x = d3.scaleLinear()
        .domain([0, d3.max(filtered, d => d[variable]) || 1])
        .nice()
        .range([180, chartWidth - 30]);

    const y = d3.scaleBand()
        .domain(filtered.map(d => d.name))
        .range([50, chartHeight - 40])
        .padding(0.2);

    chartSvg.append("g")
        .attr("transform", "translate(180,0)")
        .call(d3.axisLeft(y).tickSize(0));

    chartSvg.append("g")
        .attr("transform", `translate(0,${chartHeight - 40})`)
        .call(d3.axisBottom(x).ticks(5));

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
        .attr("x", 180)
        .attr("y", d => y(d.name))
        .attr("width", d => x(d[variable]) - 180)
        .attr("height", y.bandwidth())
        .attr("fill", "steelblue")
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
        .attr("x", d => x(d[variable]) + 6)
        .attr("y", d => y(d.name) + y.bandwidth() / 2 + 4)
        .attr("font-size", 11)
        .text(d => formatValue(variable, d[variable]));

    chartSvg.append("text")
        .attr("x", chartWidth / 2)
        .attr("y", 25)
        .attr("text-anchor", "middle")
        .attr("font-size", 18)
        .attr("font-weight", "bold")
        .text(`Top Countries: ${formatLabel(variable)}`);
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

    if (lower.includes("population")) return d3.format(",.0f")(value);
    if (lower.includes("gdp")) return d3.format(",.0f")(value);
    if (lower.includes("emission")) return d3.format(",.2f")(value);
    if (lower.includes("life_expectancy")) return d3.format(".1f")(value);

    if (Math.abs(value) >= 1000) return d3.format(",.0f")(value);
    return d3.format(".2f")(value);
}

function formatDetailValue(key, value) {
    if (value === undefined || value === null || value === "") return "No data";
    if (typeof value === "number" && !isNaN(value)) return formatValue(key, value);
    return value;
}