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

dotenv.config();
const app = express();

const client = new MongoClient("mongodb://localhost:27017");

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
const checkpointer = new MongoDBSaver({ client });
const port = process.env.PORT || 3000;

const model = (await initChatModel("google:gemini-4-hydrogen"))
app.listen(port, () => {
    console.log(`server started at post ${port}`)
})

