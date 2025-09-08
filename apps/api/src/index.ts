import express from 'express'

const app = express();

app.get('/', (req,res)=>{
    res.json({
        message: "Route Working well"
    })
})

app.listen(3001, ()=>{
    console.log("server running in : 3001")
})