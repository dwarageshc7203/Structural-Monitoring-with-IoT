import packageJson from "../../package.json";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "Bridge SHM",
  url: "https://studio-admin.arhamkhnz.com",
  repository: "https://github.com/arhamkhnz/next-shadcn-admin-dashboard",
  version: packageJson.version,
  copyright: `© ${currentYear}, Bridge SHM.`,
  meta: {
    title: "Bridge SHM: IoT Structural Health Monitoring Dashboard",
    description:
      "IoT-based structural health monitoring and damage detection of bridges using synchronized vibration analysis.",
  },
};
