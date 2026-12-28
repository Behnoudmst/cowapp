/**
 * Runs before the first paint and again on every change. Without a saved choice it follows the device.
 * The theme-color tag colors the phone's status bar. It is not in Next's viewport export, because Next would
 * add its own tags again while navigating.
 */
export const themeScript = `(function(){
var device=matchMedia("(prefers-color-scheme: dark)"),bar=document.createElement("meta");
bar.name="theme-color";
document.head.append(bar);
function apply(){
var theme;try{theme=localStorage.getItem("theme")}catch(e){}
theme=theme||(device.matches?"dark":"light");
document.documentElement.setAttribute("data-theme",theme);
bar.content=theme==="dark"?"#0c0f16":"#ffffff";
}
apply();
device.addEventListener("change",apply);
addEventListener("storage",apply);
})()`;
