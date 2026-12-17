import * as z from "zod"

/**
 * Zod schema for sly_data BYOK structure
 */
export const BYOK = z.looseObject({
    type: z.string().optional(),
    // A network can require other sly_data keys besides llm_config
    required: z.array(z.string()).optional(),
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
