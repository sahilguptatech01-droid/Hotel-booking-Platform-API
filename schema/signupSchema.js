const { z } = require("zod");

 const SignupSchema = z.object({
    name: z.string(),
    password: z.string(),
    role: z.enum(['customer', 'owner']).default('customer'),
    email: z.email().trim().toLowerCase(),
    phone: z.string().nullish()
});

 const LoginSchema=SignupSchema.pick({email:true,password:true})

 module.exports= {SignupSchema,LoginSchema}