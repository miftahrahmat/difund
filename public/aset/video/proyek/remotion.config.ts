// Konfigurasi CLI Remotion untuk `npx remotion render/still` dari folder ini.
// Semua opsi: https://remotion.dev/docs/config
import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
