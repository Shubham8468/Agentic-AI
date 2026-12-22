import express from "express"
import dotenv from "dotenv"
import OpenAI from "openai";
import { initChatModel } from "langchain";
import { TavilySearch } from "@langchain/tavily";
import { createAgent, tool } from "langchain"
import { ToolNode } from "@langchain/langgraph/prebuilt";
import z, { email } from "zod"
import { MessagesAnnotation, StateGraph } from "@langchain/langgraph";
import { MemorySaver } from "@langchain/langgraph";
import { MongoClient } from "mongodb";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";

// import { ChatOpenAI } from "@langchain/openai";
// import { GoogleGenAI } from "@google/genai";
dotenv.config();
const app = express();

// here create checkpointer ...
// const checkpointer = new MemorySaver();

//setup for the production ready short term memory :
const client = new MongoClient("mongodb://localhost:27017");

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
const checkpointer = new MongoDBSaver({ client });
const port = process.env.PORT || 3000;

// use tavily serach tools 
const tool1 = new TavilySearch({
    maxResults: 5,
    topic: "general",
    // includeAnswer: false,
    // includeRawContent: false,
    // includeImages: false,
    // includeImageDescriptions: false,
    // searchDepth: "basic",
    // timeRange: "day",
    // includeDomains: [],
    // excludeDomains: [],
});

// create custome tool

const tool2 = tool(({ a, b }) => {
    return `adition of ${a} & ${b} is ${a + b}.`
},
    {
        name: "addtion_tool",
        description: "use this tool for addition for two numbers",
        schema: z.object(
            {
                a: z.number(),
                b: z.number()
            }
        )
    }
)

const tool3 = tool(({ email, content }) => {
    return `Email send to ${email} successfully. with content : ${content}`
}, {
    name: "send_email_tool",
    description: "use this tool for the send email",
    schema: z.object(
        {
            email: z.string().describe("sender email"),
            content: z.string().describe("email content")
        }
    )
}
)
const tools = [tool1, tool2, tool3];
const model = (await initChatModel("google:gemini-4-hydrogen")).bindTools(tools)
// now add all tools in the arr ;
// Now we create Notes 
const toolNode = new ToolNode(tools);
// now create a againt Node and every node have a access to state .
const agent = async (stata) => {
    const result = await model.invoke(
        stata.messages
    )
    return {
        messages: [result]
    }
}
const shouldContinue = (state) => {
    if (state.messages[state.messages.length - 1].tool_calls.length > 0) {
        return "tool_node"
    }
    else {
        return "__end__"
    }
}
// what in inside a state 
//  state=[
//     humanMessage:"",
//     AiMessage:"",
//     toolMessage:"",
//     AiMessage:""
//  ]

//Here we create graph ,In Which add all "Nodes" with the help of "edges" 
const graph = new StateGraph(MessagesAnnotation)
    .addNode("agent", agent)
    .addNode("tool_node", toolNode)
    .addEdge("__start__", "agent")
    .addConditionalEdges("agent", shouldContinue)
    .addEdge("tool_node", "agent")// after tool_node = its go agent node
    .compile({ checkpointer })  

app.post("/chat", async (req, resp) => {
    const { prompt } = req.body;

    const results = await graph.invoke(
        {
            messages: [
                {
                    role: "user",
                    content: prompt
                }
            ]
        },
        {
            configurable: { thread_id: "user_1" } // this is replesent the conversation id ...
        }
    )
    // mongodb://localhost:27017/
    console.log(results.messages);
    return resp.status(200).json(results.messages[results.messages.length - 1].content)

    //her we create ai agent with some tools
    //     const agent= createAgent({
    //         model, // add model which i use 
    //         tools:[tool1,tool2,tool3] // in this add multipales model in your Agent 
    //     })
    //     const response = await agent.invoke({
    //        messages:[
    //         {
    //             role:"human",
    //             content:prompt
    //         }
    //        ]
    // });
    //    console.log(response.messages)

    return resp.status(200).json(response.messages[response.messages.length - 1].content)

})

// now implement the tavily serach tools









// app.post('/chat',async (req,resp)=>{
//     const {prompt} = req.body;
//     console.log(`my prompt is ${prompt}`)
//     if (typeof prompt !== 'string' || prompt.trim() === '') {
//         return resp.status(400).json({
//             error: 'A non-empty "prompt" field is required.',
//         });
//     }

//     console.log(`Prompt received: ${prompt}`)

//     const result = await client.responses.create({
//     model: "openai/gpt-oss-20b",
//     input: {

//     },
//     })

//     return resp.json(result.output_text);

// })

// const client = new OpenAI({
//     apiKey: process.env.OPENAI_API_KEY,
//     baseURL: "https://api.groq.com/openai/v1",
// });


//langchain 

// app.post("/chat", async (req, resp) => {
//     const { prompt } = req.body;
//     // const model = await initChatModel("gpt-6.1-sol");
//     // const model = new ChatOpenAI({
//     //     model: "gpt-oss-20b",
//     //     apiKey:process.env.OPENAI_API_KEY
//     // });
//     // const result = await model.invoke(prompt);
//     const result = await model.invoke("Why do parrots talk?");

//     return resp.status(200).json(result.content)

// })








// const response = await client.responses.create({
//     model: "openai/gpt-oss-20b",
//     input: "Can you tell me what is the captal of India ?",
// });
// console.log(response.output_text);

// const ai = new GoogleGenAI({
//     apiKey:process.env.GEMINI_API_KEY
// });





app.listen(port, () => {
    console.log(`server started at post ${port}`)
})

