import * as z from "zod"

/**
 * Zod schema for sly_data BYOK structure
 */
export const BYOK = z.looseObject({
    type: z.string().optional(),
    // The top-level sly_data keys the network requires, like ["llm_config"] or ["llm_config", "http_headers"].
    // A network takes BYOK keys only when this list includes "llm_config".
    required: z.array(z.string()).refine((keys) => keys.includes("llm_config")),
    properties: z
        .looseObject({
            llm_config: z
                .looseObject({
                    type: z.string().optional(),
                    properties: z
                        .record(
                            z.string(),
                            z.looseObject({
                                type: z.string().optional(),
                                description: z.string().optional(),
                            })
                        )
                        .optional(),
                })
                .optional(),
        })
        .optional(),
})
