import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

const app = express();

//cors configuration
app.use(cors(
  {
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  }
))

//limiting lenght of json data coming
app.use(express.json({
  limit: '16kb',
}))
//configuring url parsing to encode
app.use(express.urlencoded({ extended: true, limit: '16kb' }))

//any static data like files or assets to configure to point to pubilc folder in my directory
app.use(express.static('public'))

app.use(cookieParser())

export {app}

