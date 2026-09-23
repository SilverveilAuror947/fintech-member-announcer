import { InfraiRealtime } from "./infrai_realtime.js";

const apiKey = process.env.INFRAI_API_KEY;
if (!apiKey) throw new Error("Set INFRAI_API_KEY before creating the channel");

const result = await new InfraiRealtime(apiKey).createChannel("fintech-members");
console.log(JSON.stringify({ channel: "fintech-members", result }, null, 2));
