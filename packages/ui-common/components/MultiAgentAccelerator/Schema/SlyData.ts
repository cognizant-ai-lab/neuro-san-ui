import * as z from "zod"

/**
 * Zod schema for sly_data BYOK structure
 */
export const BYOK = z.looseObject({
    type: z.string().optional(),
    // A BYOK network requires llm_config, and can require other sly_data keys too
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
