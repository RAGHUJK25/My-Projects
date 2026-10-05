// =========================================================
// PRINTWISE AI
// SMART PRINT COST RECOMMENDATION
// =========================================================


// =========================================================
// GET SAVED PDF ANALYSIS
// =========================================================

function getPrintAnalysis() {

    const savedData =
        localStorage.getItem(
            "printWiseAnalysis"
        );


    if (!savedData) {

        return null;

    }


    try {

        return JSON.parse(
            savedData
        );

    } catch (error) {

        console.error(
            "Unable to read print analysis:",
            error
        );

        return null;

    }

}


// =========================================================
// CALCULATE PRINTING COST
// =========================================================

function calculatePrintingCost(
    shop,
    analysis
) {

    const bwCost =

        Number(
            analysis.blackWhitePages
        ) *

        Number(
            shop.bw_price
        );


    const colorCost =

        Number(
            analysis.colorPages
        ) *

        Number(
            shop.color_price
        );


    const totalCost =
        bwCost +
        colorCost;


    return {

        bwCost:
            bwCost,

        colorCost:
            colorCost,

        totalCost:
            totalCost

    };

}


// =========================================================
// FORMAT CURRENCY
// =========================================================

function formatCurrency(
    amount
) {

    return (
        "₹" +
        Number(amount)
            .toFixed(2)
    );

}


// =========================================================
// CALCULATE ALL SHOP COSTS
// =========================================================

function calculateShopCosts(
    shops,
    analysis
) {

    return shops.map(
        shop => {

            const cost =
                calculatePrintingCost(
                    shop,
                    analysis
                );


            return {

                ...shop,

                bwCost:
                    cost.bwCost,

                colorCost:
                    cost.colorCost,

                totalCost:
                    cost.totalCost

            };

        }
    );

}


// =========================================================
// FIND CHEAPEST SHOP
// =========================================================

function findCheapestShop(
    shops
) {

    if (
        shops.length === 0
    ) {

        return null;

    }


    return shops.reduce(
        function(
            cheapest,
            current
        ) {

            if (
                current.totalCost <
                cheapest.totalCost
            ) {

                return current;

            }


            return cheapest;

        }
    );

}


// =========================================================
// FIND NEAREST SHOP
// =========================================================

function findNearestShop(
    shops
) {

    const shopsWithDistance =
        shops.filter(
            shop =>
                shop.distance !== null &&
                shop.distance !== undefined
        );


    if (
        shopsWithDistance.length === 0
    ) {

        return null;

    }


    return shopsWithDistance.reduce(
        function(
            nearest,
            current
        ) {

            if (
                current.distance <
                nearest.distance
            ) {

                return current;

            }


            return nearest;

        }
    );

}


// =========================================================
// FIND BEST VALUE SHOP
// =========================================================
//
// This is a simple explainable scoring model.
//
// 70% = cost
// 30% = distance
//
// Lower score = better
// =========================================================

function calculateRecommendationScore(
    shop,
    shops
) {

    const costs =
        shops.map(
            s => s.totalCost
        );


    const distances =
        shops

            .filter(
                s =>
                    s.distance !== null &&
                    s.distance !== undefined
            )

            .map(
                s =>
                    s.distance
            );


    const minimumCost =
        Math.min(...costs);


    const maximumCost =
        Math.max(...costs);


    let costScore = 0;


    if (
        maximumCost !==
        minimumCost
    ) {

        costScore =

            (
                shop.totalCost -
                minimumCost
            )

            /

            (
                maximumCost -
                minimumCost
            );

    }


    let distanceScore = 0;


    if (
        shop.distance !== null &&
        distances.length > 0
    ) {

        const minimumDistance =
            Math.min(
                ...distances
            );


        const maximumDistance =
            Math.max(
                ...distances
            );


        if (
            maximumDistance !==
            minimumDistance
        ) {

            distanceScore =

                (
                    shop.distance -
                    minimumDistance
                )

                /

                (
                    maximumDistance -
                    minimumDistance
                );

        }

    }


    const score =

        (
            costScore * 0.70
        )

        +

        (
            distanceScore * 0.30
        );


    return score;

}


// =========================================================
// GET BEST RECOMMENDATION
// =========================================================

function getBestRecommendation(
    shops
) {

    if (
        shops.length === 0
    ) {

        return null;

    }


    const scoredShops =
        shops.map(
            shop => ({

                ...shop,

                recommendationScore:
                    calculateRecommendationScore(
                        shop,
                        shops
                    )

            })
        );


    scoredShops.sort(
        (
            a,
            b
        ) =>

            a.recommendationScore -
            b.recommendationScore

    );


    return scoredShops[0];

}


// =========================================================
// DISPLAY PDF SUMMARY
// =========================================================

function displayAnalysisSummary(
    analysis
) {

    document.getElementById(
        "recommendTotalPages"
    ).textContent =
        analysis.totalPages;


    document.getElementById(
        "recommendBWPages"
    ).textContent =
        analysis.blackWhitePages;


    document.getElementById(
        "recommendColorPages"
    ).textContent =
        analysis.colorPages;

}


// =========================================================
// DISPLAY BEST SHOP
// =========================================================

function displayBestShop(
    shop,
    cheapest,
    nearest
) {

    const bestShop =
        document.getElementById(
            "bestShop"
        );


    if (!shop) {

        bestShop.innerHTML = `

            <div class="no-recommendation">

                No recommendation
                available.

            </div>

        `;

        return;

    }


    let reason =
        "Best overall option";


    if (
        cheapest &&
        shop.id === cheapest.id
    ) {

        reason =
            "Lowest printing cost";

    }


    if (
        nearest &&
        shop.id === nearest.id &&
        cheapest &&
        shop.id !== cheapest.id
    ) {

        reason =
            "Best balance of price and distance";

    }


    bestShop.innerHTML = `

        <div class="best-shop-icon">
            🏆
        </div>


        <div class="best-shop-content">

            <p class="recommend-label">
                RECOMMENDED SHOP
            </p>


            <h3>
                ${escapeHTML(
                    shop.shop_name
                )}
            </h3>


            <p>
                📍 ${escapeHTML(
                    shop.address
                )}
            </p>


            <div class="recommend-stats">

                <div>

                    <span>
                        Estimated Cost
                    </span>

                    <strong>
                        ${formatCurrency(
                            shop.totalCost
                        )}
                    </strong>

                </div>


                <div>

                    <span>
                        Distance
                    </span>

                    <strong>

                        ${
                            shop.distance !== null &&
                            shop.distance !== undefined

                            ?

                            shop.distance.toFixed(2) +
                            " km"

                            :

                            "N/A"

                        }

                    </strong>

                </div>

            </div>


            <div class="recommend-reason">

                🧠 ${reason}

            </div>

        </div>

    `;

}


// =========================================================
// DISPLAY SHOP COMPARISON
// =========================================================

function displayComparison(
    shops
) {

    const comparisonList =
        document.getElementById(
            "comparisonList"
        );


    comparisonList.innerHTML =
        "";


    shops.forEach(
        function(
            shop,
            index
        ) {

            const item =
                document.createElement(
                    "div"
                );


            item.className =
                "comparison-card";


            item.innerHTML = `

                <div class="comparison-rank">

                    #${index + 1}

                </div>


                <div class="comparison-info">

                    <h4>

                        ${escapeHTML(
                            shop.shop_name
                        )}

                    </h4>


                    <p>

                        📍

                        ${shop.distance !== null &&
                        shop.distance !== undefined

                            ?

                            shop.distance.toFixed(2) +
                            " km"

                            :

                            "Distance unavailable"

                        }

                    </p>

                </div>


                <div class="comparison-price">

                    <span>
                        Estimated Cost
                    </span>

                    <strong>

                        ${formatCurrency(
                            shop.totalCost
                        )}

                    </strong>

                </div>


                <div class="comparison-breakdown">

                    B&W:
                    ${formatCurrency(
                        shop.bwCost
                    )}

                    <br>

                    Color:
                    ${formatCurrency(
                        shop.colorCost
                    )}

                </div>

            `;


            comparisonList.appendChild(
                item
            );

        }
    );

}


// =========================================================
// ESCAPE HTML
// =========================================================

function escapeHTML(
    value
) {

    if (
        value === null ||
        value === undefined
    ) {

        return "";

    }


    return String(value)

        .replace(
            /&/g,
            "&amp;"
        )

        .replace(
            /</g,
            "&lt;"
        )

        .replace(
            />/g,
            "&gt;"
        )

        .replace(
            /"/g,
            "&quot;"
        )

        .replace(
            /'/g,
            "&#039;"
        );

}


// =========================================================
// MAIN RECOMMENDATION FUNCTION
// =========================================================

function generateRecommendation(
    shops
) {

    const analysis =
        getPrintAnalysis();


    if (!analysis) {

        console.log(
            "No PDF analysis found."
        );

        return;

    }


    if (
        !shops ||
        shops.length === 0
    ) {

        return;

    }


    displayAnalysisSummary(
        analysis
    );


    const shopsWithCosts =
        calculateShopCosts(
            shops,
            analysis
        );


    const cheapest =
        findCheapestShop(
            shopsWithCosts
        );


    const nearest =
        findNearestShop(
            shopsWithCosts
        );


    const recommended =
        getBestRecommendation(
            shopsWithCosts
        );


    displayBestShop(

        recommended,

        cheapest,

        nearest

    );


    shopsWithCosts.sort(
        (
            a,
            b
        ) =>

            a.totalCost -
            b.totalCost

    );


    displayComparison(
        shopsWithCosts
    );


    document.getElementById(
        "recommendationSection"
    ).style.display =
        "block";

}


// =========================================================
// EXPORT FUNCTION
// =========================================================

window.generateRecommendation =
    generateRecommendation;