/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next 16 blocks dev resources (hot reload, client scripts) for any host except localhost, which leaves the page
  // visible but dead (buttons do nothing) when opened as http://127.0.x.x:3000 or by LAN address. Allow loopback and
  // private-network addresses in development only; this setting has no effect on production builds.
  allowedDevOrigins: ["127.0.0.1", "127.0.2.2", "127.*.*.*", "192.168.*.*", "10.*.*.*", "*.local"],
};

export default nextConfig;
