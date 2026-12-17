const { z } = require("zod");


 const HotelSchema = z.object({

    name: z.string().trim().min(1),
    description: z.string().trim().min(1),
    city: z.string().trim().min(1).toLowerCase(),
    country: z.string().trim().min(1).toLowerCase(),
    amenities: z.array(z.string()).default([])

})

module.exports=HotelSchema