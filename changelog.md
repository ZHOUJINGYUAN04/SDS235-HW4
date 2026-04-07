# Changelog

In order to receive a regrade on this submission you **must** fully answer the following. Incomplete or missing answers will result in no regrade. 

## 1. Clearly list all changes you made from your last submission to this submission.

- **Added map legend** with a color gradient, min/max value labels, and a "No data" swatch positioned in the bottom-right of the choropleth map.
- **Added legend title** (bold variable name) above the legend so the visual encoding is clearly labeled.
- **Added map title** ("World Map: [Variable]") rendered directly on the SVG so the map is self-describing.
- **Added units to all values** — tooltip and details panel now display formatted values with units (e.g., "$1,234,567M USD" for GDP, "72.3 yrs" for life expectancy, "1,234,567 people" for population, "%" for unemployment, "km²" for surface area).
- **Added x-axis to bar chart** with compact SI-prefix tick labels that include units (e.g., "$1.2M", "3.4B", "72 yr", "5%").
- **Added y-axis title** ("Country") to the bar chart, rotated 90°.
- **Added bar chart title** ("Top Countries: [Variable]") and x-axis label at the bottom.
- **Added ocean background and graticule lines** to the choropleth map — a light-blue sphere path and lat/lon grid lines provide geospatial context.
- **Added geospatial analysis section** below the main container explaining how the choropleth, region filter, bar chart, and drill-down details support spatial analysis.
- **Fixed bar chart color encoding** — bars now use the same sequential blue color scale as the map (color encodes data value) instead of a flat steelblue color.
- **Made layout fully responsive** — SVGs use `viewBox` + `width: 100%; height: auto` so they scale with the browser window; panels use CSS flexbox proportions (`flex: 2 1 420px` / `flex: 1 1 260px`) instead of fixed pixel widths.
- **Fixed life expectancy bug** — empty CSV strings were incorrectly parsed as 0 due to `!isNaN("") === true`; changed guard to `typeof === "number"` to correctly skip missing values.
- **Added clear button** to reset country selection.
- **Added country search box** for filtering by name.
- **Updated sketch.svg** — created an SVG wireframe showing the two-column layout, all controls, legend, interaction annotations, and geospatial analysis rationale.
- **Revised User Testing.txt** — rewrote tasks as specific analysis questions about geographic patterns rather than click instructions.

## 2. Reflect on your experience prioritizing, working on, and completing this assignment. Moving forward, what changes will you make in these areas to work towards better first submissions of assignments? 

In the first submission, I focused on getting the core visualization logic working (data loading, map rendering, bar chart) but underestimated how much the presentation layer matters for a graded VA system. I assumed that rendering data correctly was sufficient, but the grader's feedback made clear that visual encoding must be self-describing — legends, axis labels, titles, and units are not optional polish but core requirements.

Moving forward, I will spend more time on the final pass: opening the visualization and asking "can a viewer understand what they are seeing without reading the code?" If any chart element requires outside knowledge to interpret (what color means, what axis units are, what variable is displayed), that element is incomplete.

## 3. Reflect on your learning from this resubmission. What content were you shaky on in the pervious submission, and how did you augment your learning to do better in this submission? What learning strategies did this redo help you develop that you will use on future first submissions of assignments?

I was shaky on two things: (1) D3 legend construction — I knew how to apply a color scale to shapes but had not implemented a standalone gradient legend with labeled min/max values before; (2) responsive SVG sizing — I defaulted to fixed pixel dimensions because that was the approach in course examples, without realizing that `viewBox` + CSS `width: 100%` is the correct pattern for fluid layouts.

For the resubmission, I worked through the D3 documentation on `linearGradient`, `defs`, and `stop` elements to build the legend, and read about SVG `viewBox` + `preserveAspectRatio` to understand how to make SVGs scale properly. I also debugged the life expectancy empty-string issue by tracing through JavaScript's type coercion rules, which deepened my understanding of why explicit type checks (`typeof === "number"`) are safer than truthiness checks (`!isNaN`) for numeric validation.

The main learning strategy this redo reinforced: test with real data edge cases early. The empty-string bug only appeared for certain countries in the CSV, so it would have been caught immediately if I had spot-checked the output for countries with missing life expectancy values during the first submission.
