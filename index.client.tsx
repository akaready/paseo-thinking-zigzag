import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ITEM_KIND, itemSchema, thoughtItem, toolItem } from "./client/items";
import { ItemRow } from "./client/run";
import { closeLightbox, openLightbox, prepareLightbox } from "./client/lightbox";
import { installShotClicks, installStyles } from "./client/web";

export default function contribute(client: PluginClientContext) {
  const removeStyles = installStyles();
  prepareLightbox();
  const removeShotClicks = installShotClicks(openLightbox);
  client.addTimelineTransformer({
    id: "thoughts",
    query: { itemType: "reasoning" },
    transform: ({ item, phase }) => thoughtItem(item, phase),
  });
  client.addTimelineTransformer({
    id: "tool-calls",
    query: { itemType: "tool_call" },
    transform: ({ item, phase }) => toolItem(item, phase),
  });
  client.addTimelineRenderer({
    kind: ITEM_KIND,
    version: 2,
    schema: itemSchema,
    Component: ItemRow,
  });
  return () => {
    removeShotClicks();
    closeLightbox();
    removeStyles();
  };
}
