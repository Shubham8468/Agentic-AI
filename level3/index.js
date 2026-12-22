import express, { json } from "express"
import dotenv from "dotenv"
import OpenAI from "openai";
import { initChatModel } from "langchain";
import { TavilySearch } from "@langchain/tavily";
import { createAgent, tool } from "langchain"
import { ToolNode } from "@langchain/langgraph/prebuilt";
import z, { email, string } from "zod"
import { Command, interrupt, MessagesAnnotation, StateGraph, StateSchema } from "@langchain/langgraph";
import { MemorySaver } from "@langchain/langgraph";
import { MongoClient } from "mongodb";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";
import { randomUUID } from "node:crypto"
import { ChatGroq } from "@langchain/groq"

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
// const tool1 = new TavilySearch({
//     maxResults: 5,
//     topic: "general",
//     // includeAnswer: false,
//     // includeRawContent: false,
//     // includeImages: false,
//     // includeImageDescriptions: false,
//     // searchDepth: "basic",
//     // timeRange: "day",
//     // includeDomains: [],
//     // excludeDomains: [],
// });

// // create custome tool

// const tool2 = tool(({ a, b }) => {
//     return `adition of ${a} & ${b} is ${a + b}.`
// },
//     {
//         name: "addtion_tool",
//         description: "use this tool for addition for two numbers",
//         schema: z.object(
//             {
//                 a: z.number(),
//                 b: z.number()
//             }
//         )
//     }
// )

// const tool3 = tool(({ email, content }) => {
//     return `Email send to ${email} successfully. with content : ${content}`
// }, {
//     name: "send_email_tool",
//     description: "use this tool for the send email",
//     schema: z.object(
//         {
//             email: z.string().describe("sender email"),
//             content: z.string().describe("email content")
//         }
//     )
// }
// )






// 1. first we create a model 
// 2. then we create "state" that are store the all things
// 3. then create "Agent Node"
// 4. After this 
const model = (await initChatModel("google:gemini-4-hydrogen"))
const customeState = new StateSchema({
    prompt: z.string(),
    approvalRequires: z.boolean(),
    aiResponse: z.string(),
    approved: z.boolean(),
    result: z.string()
})

const agent = async (stata) => {
    const result = await model.invoke(
        [
            {
                role: "system",
                content: ` You are a helpful assistant
                If the user is greeting or asking a normal question, respond normally and set approvalRequires to false.

                If the request requires a sensitive external action, such as sending an email or deleting a file, 
                set approvalRequires to true.


                Return JSON with:
                {
                "response":"your response",
                "approvalRequires":true or false
                }
                `
            },
            {
                role: "user",
                content: stata.prompt
            }
        ]
    )
    const parsed = JSON.parse(result.content)
    return {
        aiResponse: parsed.response,
        approvalRequires: parsed.approvalRequires
    }
}


// 

const approvalNode = async (state) => {
    // in this function we use "intruced function"
    const answer = interrupt({
        message: "Do you approve this action",
        prompt: state.prompt,
        aiResponse: state.aiResponse
    })
    // Then we bodify our state : user send yes or not ?
    // So in this case we modify approved state
    return {
        approved: String(answer).trim().toLowerCase() === "yes"
    }


}

const actionNode = async (state) => {
    if (state.approved) {
        return {
            result: `approved ${state.aiResponse}`
        }
    }
    return {
        result: "action reject by Human"
    }

}

const shouldContinue = async (state) => {
    if (state.approvalRequires == true) {
        return "approvel"
    } else {
        return "__end__"
    }
}

const graph = new StateGraph(customeState)
    .addNode("agent", agent)
    .addNode("approvel", approvalNode)
    .addNode("action", actionNode)
    .addEdge("__start__", "agent")
    .addConditionalEdges("agent", shouldContinue)
    .addEdge("approvel", "action")
    .addEdge("action", "__end__")
    .compile({ checkpointer })

app.post("/chat", async (req, resp) => {
    const { prompt } = req.body;
    const threadId = randomUUID();// generate random thread_id 
    console.log(`api hit ${prompt}`);
    const results = await graph.invoke(
        {
            prompt
        },
        {
            configurable: { thread_id: threadId } // this is replesent the conversation id ...
        }

    ) 
    // mongodb://localhost:27017/
    console.log(results.messages);
    return resp.status(200).json(
        {
            threadId,
            Result: results.result,
            ai:results.aiResponse
        }

    )
})


// after this ai flow is resume 


app.post("/chat/resume", async (req, resp) => {
    const { threadId, answer } = req.body;
    const results = await graph.invoke(
        new Command(
            {
                resume: String(answer)
            }
        ),
        {
            configurable: { thread_id: threadId }
        }
    )
    return resp.status(200).json({
        threadId,
        Result:results.result,
        ai:results.aiResponse
    })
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

