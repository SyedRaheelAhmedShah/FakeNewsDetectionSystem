import React from 'react';
import {StyleSheet,View} from 'react-native';
export default function GradientFill({from}: {from:string;to:string;steps?:number}){return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:from}]}/>;}
