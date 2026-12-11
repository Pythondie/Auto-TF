// Khuc xa vien (filter:url(#svg) tren lop co backdrop-filter) chi Chromium ve dung -> data-glass-refract=1 chi o Chromium
// va khi nguoi dung chua tat "Kinh khuc xa" (Hinh nen). Script chon tang kinh (1.10) - chay INLINE (nonce) trong <head> TRUOC khi ve, dat data-glass-tier tren <html>.
// T3 giam chuyen dong / tiet kiem du lieu · T2 khong backdrop-filter / giam trong suot · T1 cam ung / man < 1024px /
// RAM <= 4GB / <= 4 nhan · T0 day du. Loi bat ky -> giu T1 (an toan, re).
export const GLASS_TIER_SCRIPT = `(function(){var d=document.documentElement,t=1;try{var m=function(q){return matchMedia(q).matches},n=navigator,c=n.connection||{},s=window.CSS&&CSS.supports;
if(m("(prefers-reduced-motion: reduce)")||c.saveData)t=3;
else if(!(s&&(CSS.supports("backdrop-filter","blur(1px)")||CSS.supports("-webkit-backdrop-filter","blur(1px)")))||m("(prefers-reduced-transparency: reduce)"))t=2;
else if(m("(hover: none)")||m("(max-width: 1023px)")||(n.deviceMemory&&n.deviceMemory<=4)||(n.hardwareConcurrency&&n.hardwareConcurrency<=4))t=1;
else t=0;
var b=(n.userAgentData&&n.userAgentData.brands)||[],r=0;for(var i=0;i<b.length;i++)if(/Chromium/.test(b[i].brand))r=1;
try{var w=JSON.parse(localStorage.getItem("tocvinhuni:wallpaper.v1")||"null");if(w&&w.refract===false)r=0}catch(e){}
d.setAttribute("data-glass-refract",String(r))}catch(e){}d.setAttribute("data-glass-tier",String(t))})()`;
