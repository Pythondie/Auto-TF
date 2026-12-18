// Nhan dien request do lo hong (bot quet) - dung cho bay may quet trong middleware.ts. Thuan (khong I/O), chay ca Edge.
// Web nay KHONG co duong dan nao khop cac mau duoi (khong PHP / WordPress / Java, khong file cau hinh cong khai)
// -> khop = gan nhu chac chan la bot do file nhay cam. Them mau moi: dam bao KHONG trung route that (tests/honeypot.test.mjs).
const PROBE_SEGMENT = /(?:^|\/)(?:\.(?:env|git|svn|hg|bzr|aws|ssh|docker|npmrc|yarnrc|htaccess|htpasswd|DS_Store|vscode|idea|terraform)(?:[./]|$)|(?:wp-(?:admin|login|content|includes|config|json)|xmlrpc\.php|phpmyadmin|phpMyAdmin|pma|adminer|cgi-bin|actuator|server-status|server-info|phpunit|boaform|HNAP1|autodiscover|telescope|_ignition|jenkins|druid|id_rsa|web\.config|database\.yml|docker-compose\.ya?ml|\.?config\.(?:php|ya?ml))(?:\/|$))/i;
const PROBE_EXT = /\.(?:php\d?|phtml|phar|asp|aspx|ashx|asmx|jsp|jspx|do|action|cgi|pl|sql|sqlite|db|bak|backup|old|orig|swp|save|tar|tgz|gz|rar|7z|pem|key|p12|pfx|log|ini|conf)$/i;
const PROBE_RAW = /(?:\.\.\/|\.\.%2f|%2e%2e|%252e|\/etc\/passwd|\/proc\/self|win\.ini|<script|%3cscript|\$\{jndi:|%24%7bjndi)/i;

export function isProbe(pathname: string, rawUrl = ""): boolean {
  if (pathname.startsWith("/.well-known/")) return false; // assetlinks / security.txt hop le
  return PROBE_SEGMENT.test(pathname) || PROBE_EXT.test(pathname) || PROBE_RAW.test(rawUrl);
}
