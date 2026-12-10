// =========================================================
// PRINTWISE AI
// NEARBY PRINTING SHOPS
// =========================================================


const API_URL =
    window.location.origin;


const shopList =
    document.getElementById("shopList");


const shopSearch =
    document.getElementById("shopSearch");


const searchButton =
    document.getElementById("searchButton");


const locationButton =
    document.getElementById("locationButton");


const locationStatus =
    document.getElementById("locationStatus");


// =========================================================
// GLOBAL VARIABLES
// =========================================================

let allShops = [];

let userLatitude = null;

let userLongitude = null;


// =========================================================
// LOAD SHOPS
// =========================================================

async function loadShops() {

    try {

        shopList.innerHTML = `
            <div class="loading">
                Loading printing shops...
            </div>
        `;


        const response =
            await fetch(
                API_URL + "/shops/"
            );


        if (!response.ok) {

            throw new Error(
                "Unable to load printing shops."
            );

        }


        const data =
            await response.json();


        console.log(
            "Shop API response:",
            data
        );


        allShops =
            data.shops || [];

displayShops(
    allShops
);

generateRecommendation(
    allShops
);

    } catch (error) {

        console.error(
            "Shop loading error:",
            error
        );


        shopList.innerHTML = `
            <div class="shop-error">

                <h3>
                    Unable to load shops
                </h3>

                <p>
                    Make sure the PrintWise AI
                    backend is running.
                </p>

            </div>
        `;

    }

}


// =========================================================
// GET USER LOCATION
// =========================================================

function getUserLocation() {


    if (!navigator.geolocation) {

        locationStatus.textContent =
            "Geolocation is not supported by this browser.";

        return;

    }


    locationButton.disabled = true;

    locationButton.textContent =
        "📍 Detecting Location...";


    locationStatus.textContent =
        "Requesting your current location...";


    navigator.geolocation.getCurrentPosition(

        function(position) {

            userLatitude =
                position.coords.latitude;


            userLongitude =
                position.coords.longitude;


            console.log(
                "User latitude:",
                userLatitude
            );


            console.log(
                "User longitude:",
                userLongitude
            );


            locationStatus.textContent =
                "Your location has been detected. Showing nearest shops first.";


            locationButton.textContent =
                "✓ Location Detected";


            locationButton.disabled =
                false;


            sortByDistance();


        },


        function(error) {

            console.error(
                "Location error:",
                error
            );


            locationButton.disabled =
                false;


            locationButton.textContent =
                "📍 Use My Location";


            handleLocationError(
                error
            );

        },

        {

            enableHighAccuracy: true,

            timeout: 10000,

            maximumAge: 60000

        }

    );

}


// =========================================================
// LOCATION ERROR
// =========================================================

function handleLocationError(
    error
) {

    switch(error.code) {

        case error.PERMISSION_DENIED:

            locationStatus.textContent =
                "Location permission was denied. Please allow location access.";

            break;


        case error.POSITION_UNAVAILABLE:

            locationStatus.textContent =
                "Your location is currently unavailable.";

            break;


        case error.TIMEOUT:

            locationStatus.textContent =
                "Location request timed out. Please try again.";

            break;


        default:

            locationStatus.textContent =
                "Unable to detect your location.";

    }

}


// =========================================================
// HAVERSINE DISTANCE
// =========================================================

function calculateDistance(

    latitude1,
    longitude1,
    latitude2,
    longitude2

) {

    const earthRadius =
        6371;


    const lat1 =
        latitude1 *
        Math.PI /
        180;


    const lat2 =
        latitude2 *
        Math.PI /
        180;


    const deltaLatitude =
        (
            latitude2 -
            latitude1
        ) *
        Math.PI /
        180;


    const deltaLongitude =
        (
            longitude2 -
            longitude1
        ) *
        Math.PI /
        180;


    const a =

        Math.sin(
            deltaLatitude / 2
        ) *
        Math.sin(
            deltaLatitude / 2
        )

        +

        Math.cos(lat1) *
        Math.cos(lat2) *

        Math.sin(
            deltaLongitude / 2
        ) *
        Math.sin(
            deltaLongitude / 2
        );


    const c =

        2 *

        Math.atan2(

            Math.sqrt(a),

            Math.sqrt(
                1 - a
            )

        );


    return earthRadius * c;

}


// =========================================================
// ADD DISTANCE TO SHOPS
// =========================================================

function addDistanceToShops(
    shops
) {

    if (
        userLatitude === null ||
        userLongitude === null
    ) {

        return shops;

    }


    return shops.map(
        shop => {

            if (

                shop.latitude === null ||
                shop.longitude === null ||
                shop.latitude === undefined ||
                shop.longitude === undefined

            ) {

                return {

                    ...shop,

                    distance: null

                };

            }


            const distance =
                calculateDistance(

                    userLatitude,

                    userLongitude,

                    Number(shop.latitude),

                    Number(shop.longitude)

                );


            return {

                ...shop,

                distance: distance

            };

        }
    );

}


// =========================================================
// SORT BY DISTANCE
// =========================================================

function sortByDistance() {

    let shops =
        addDistanceToShops(
            allShops
        );


    shops.sort(
        function(a, b) {

            if (
                a.distance === null ||
                a.distance === undefined
            ) {

                return (
                    b.distance === null ||
                    b.distance === undefined
                )
                    ? 0
                    : 1;

            }


            if (
                b.distance === null ||
                b.distance === undefined
            ) {

                return -1;

            }


            return (
                a.distance -
                b.distance
            );

        }
    );


    displayShops(shops);

generateRecommendation(shops);

}


// =========================================================
// FORMAT DISTANCE
// =========================================================

function formatDistance(
    distance
) {

    if (
        distance === null ||
        distance === undefined
    ) {

        return "Distance unavailable";

    }


    if (
        distance < 1
    ) {

        const meters =
            Math.round(
                distance * 1000
            );


        return (
            meters +
            " m away"
        );

    }


    return (
        distance.toFixed(2) +
        " km away"
    );

}


// =========================================================
// DISPLAY SHOPS
// =========================================================

function displayShops(
    shops
) {

    if (
        shops.length === 0
    ) {

        shopList.innerHTML = `

            <div class="no-shops">

                <h3>
                    No printing shops found
                </h3>

                <p>
                    Try another search.
                </p>

            </div>

        `;

        return;

    }


    shopList.innerHTML =
        "";


    shops.forEach(
        shop => {


            const card =
                document.createElement(
                    "div"
                );


            card.className =
                "shop-card";


            const distanceText =
                formatDistance(
                    shop.distance
                );


            card.innerHTML = `

                <div class="shop-card-top">

                    <div>

                        <h2>
                            ${escapeHTML(
                                shop.shop_name
                            )}
                        </h2>

                        <p class="shop-location">

                            📍

                            ${escapeHTML(
                                shop.address
                            )},

                            ${escapeHTML(
                                shop.city
                            )}

                        </p>

                    </div>


                    <span class="${
                        shop.is_open
                        ? "open"
                        : "closed"
                    }">

                        ${
                            shop.is_open
                            ? "● Open"
                            : "● Closed"
                        }

                    </span>

                </div>



                <div class="distance-display">

                    📏

                    <strong>
                        ${distanceText}
                    </strong>

                </div>



                <div class="shop-prices">


                    <div>

                        <span>
                            B&W
                        </span>

                        <strong>
                            ₹${shop.bw_price}
                        </strong>

                        <small>
                            / page
                        </small>

                    </div>



                    <div>

                        <span>
                            Color
                        </span>

                        <strong>
                            ₹${shop.color_price}
                        </strong>

                        <small>
                            / page
                        </small>

                    </div>



                    <div>

                        <span>
                            Duplex
                        </span>

                        <strong>
                            ₹${shop.duplex_price}
                        </strong>

                        <small>
                            / sheet
                        </small>

                    </div>


                </div>



                <div class="shop-services">


                    ${
                        shop.binding_available
                        ? "<span>📚 Binding</span>"
                        : ""
                    }


                    ${
                        shop.lamination_available
                        ? "<span>📋 Lamination</span>"
                        : ""
                    }


                    ${
                        shop.scanning_available
                        ? "<span>📷 Scanning</span>"
                        : ""
                    }


                    ${
                        shop.photocopy_available
                        ? "<span>📄 Photocopy</span>"
                        : ""
                    }


                </div>



                <div class="shop-contact">

                    <span>
                        📞 ${escapeHTML(
                            shop.phone
                        )}
                    </span>


                    <span>

                        🕐

                        ${escapeHTML(
                            shop.open_time || "--"
                        )}

                        -

                        ${escapeHTML(
                            shop.close_time || "--"
                        )}

                    </span>

                </div>



                <div class="shop-actions">


                    <button

                        class="shop-details-button"

                        onclick="
                            viewShop(${shop.id})
                        "

                    >

                        View Shop

                    </button>



                    <button

                        class="directions-button"

                        onclick="
                            openDirections(
                                ${shop.latitude},
                                ${shop.longitude}
                            )
                        "

                    >

                        🗺️ Directions

                    </button>


                </div>

            `;


            shopList.appendChild(
                card
            );

        }
    );

}


// =========================================================
// SEARCH SHOPS
// =========================================================

function searchShops() {

    const search =
        shopSearch.value
            .trim()
            .toLowerCase();


    if (!search) {

        if (
            userLatitude !== null
        ) {

            sortByDistance();

        } else {

            displayShops(
                allShops
            );

        }

        return;

    }


    let filtered =
        allShops.filter(
            shop =>

                shop.shop_name
                    .toLowerCase()
                    .includes(search)

                ||

                shop.city
                    .toLowerCase()
                    .includes(search)

                ||

                shop.address
                    .toLowerCase()
                    .includes(search)

        );


    filtered =
        addDistanceToShops(
            filtered
        );


    if (
        userLatitude !== null
    ) {

        filtered.sort(
            (a, b) => {

                if (
                    a.distance === null ||
                    a.distance === undefined
                ) {

                    return (
                        b.distance === null ||
                        b.distance === undefined
                    )
                        ? 0
                        : 1;

                }


                if (
                    b.distance === null ||
                    b.distance === undefined
                ) {

                    return -1;

                }


                return (
                    a.distance -
                    b.distance
                );

            }
        );

    }


    displayShops(
        filtered
    );

}


// =========================================================
// OPEN GOOGLE MAPS DIRECTIONS
// =========================================================

function openDirections(
    latitude,
    longitude
) {

    if (
        latitude === null ||
        longitude === null
    ) {

        alert(
            "Location information is not available for this shop."
        );

        return;

    }


    const url =

        "https://www.google.com/maps/dir/?api=1" +

        "&destination=" +

        encodeURIComponent(
            latitude +
            "," +
            longitude
        );


    window.open(
        url,
        "_blank"
    );

}


// =========================================================
// VIEW SHOP
// =========================================================

function viewShop(
    shopId
) {

    window.location.href =
        "shop-details.html?id=" +
        shopId;

}


// =========================================================
// BASIC HTML SECURITY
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
// EVENTS
// =========================================================

searchButton.addEventListener(
    "click",
    searchShops
);


shopSearch.addEventListener(
    "input",
    searchShops
);


locationButton.addEventListener(
    "click",
    getUserLocation
);


// =========================================================
// START APPLICATION
// =========================================================

loadShops();