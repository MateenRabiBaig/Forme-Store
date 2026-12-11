import { GoogleGenAI, Type } from "@google/genai";
import { executeTool } from "./tools.js";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const tools = [
  {
    functionDeclarations: [
      {
        name: "search_products",
        description: "Search actual products in the store.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            search: { type: Type.STRING },
            category: { type: Type.STRING },
            maxPrice: { type: Type.NUMBER }
          },
          required: ["search", "category", "maxPrice"]
        }
      },
      {
        name: "get_cart_total",
        description: "Get the authenticated customer's cart total.",
        parameters: {
          type: Type.OBJECT,
          properties: {},
          required: []
        }
      },
      {
        name: "add_to_cart",
        description: "Add a product to the customer's cart.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            productId: { type: Type.STRING },
            quantity: { type: Type.INTEGER }
          },
          required: ["productId", "quantity"]
        }
      },
      {
        name: "add_product",
        description: "Add a product to the store. Admin only.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            price: { type: Type.NUMBER },
            category: { type: Type.STRING },
            image: { type: Type.STRING },
            stock: { type: Type.INTEGER }
          },
          required: [
            "name",
            "description",
            "price",
            "category",
            "image",
            "stock"
          ]
        }
      },
      {
        name: "delete_product",
        description: "Delete a product. Admin only, requires confirmation.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            productId: { type: Type.STRING }
          },
          required: ["productId"]
        }
      }
    ]
  }
];

export async function runAgent(message, user) {
  const systemInstruction = `
You are FORME's AI shopping and store management assistant.

Current user role: ${user.role}

For customers:
- Search products.
- Add and manage cart items.
- Calculate cart totals.
- Answer questions using actual store data.

For administrators:
- Add, update and manage products.
- Manage inventory.
- Retrieve store information.

Rules:
- Always use tools for actual database information.
- Never invent product names, prices or stock.
- Never claim an action succeeded unless it actually did.
- Never perform admin actions for customers.
- Ask for missing product information.
- Require explicit confirmation before destructive operations.
- Use INR currency.
- Keep answers short and conversational.
`;

  let contents = [
    {
      role: "user",
      parts: [{ text: message }]
    }
  ];

  for (let step = 0; step < 6; step++) {
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
        tools,
        toolConfig: {
          functionCallingConfig: {
            mode: "AUTO"
          }
        }
      }
    });

    const calls = response.functionCalls || [];

    if (calls.length === 0) {
      return response.text || "How else can I help you?";
    }

    contents.push(response.candidates[0].content);

    const functionResponses = [];

    for (const call of calls) {
      try {
        const result = await executeTool(
          call.name,
          call.args,
          user
        );

        functionResponses.push({
          functionResponse: {
            name: call.name,
            response: { result }
          }
        });
      } catch (error) {
        functionResponses.push({
          functionResponse: {
            name: call.name,
            response: { error: error.message }
          }
        });
      }
    }

    contents.push({
      role: "user",
      parts: functionResponses
    });
  }

  return "I couldn't complete that request. Please try again.";
}