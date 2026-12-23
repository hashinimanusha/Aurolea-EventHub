const snowContainer = document.createElement("div");

snowContainer.id = "snow-container";
snowContainer.setAttribute("aria-hidden", "true");

document.body.appendChild(snowContainer);

for (let i = 0; i < 40; i++) {

    const snowflake = document.createElement("span");

    snowflake.className = "snowflake";
    snowflake.textContent = "❄";

    snowflake.style.left = Math.random() * 100 + "vw";
    snowflake.style.fontSize = Math.random() * 15 + 8 + "px";
    snowflake.style.animationDuration = Math.random() * 8 + 5 + "s";
    snowflake.style.animationDelay = Math.random() * -10 + "s";
    snowflake.style.opacity = Math.random() * 0.6 + 0.3;

    snowContainer.appendChild(snowflake);
}